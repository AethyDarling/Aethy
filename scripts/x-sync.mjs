#!/usr/bin/env node
// X (Twitter) -> site sync.
//
// Run by .github/workflows/x-sync.yml every 30 minutes. It asks the X API
// for the owner's OWN recent posts and writes:
//
//   content/x/posts.json      the list the site is built from
//   public/x/<id>-<n>.<ext>   the posts' pictures (for a video or GIF only
//                             its still preview picture, never the video)
//
// Rules this file must never break:
//   * X charges per post it hands over, so a normal run asks only for posts
//     newer than the newest one already on the site (one request, usually
//     an empty answer). Twice per UTC day the latest X_MAX_POSTS posts are
//     read again in full -- at the first run of the day and again in the
//     hour after 12:00 UTC -- so posts deleted or edited on X leave the
//     site well within 24 hours, as X's developer rules require. After a
//     full check the site lists only posts X has just confirmed still exist.
//   * A post's text is stored as written. The only changes are the ones X
//     itself makes when showing a post: t.co short links become the links
//     they stand for, the trailing t.co link that only points at the post's
//     own picture/video is dropped, and X's transport escaping of & < > is
//     undone. Dates are kept. Every post keeps its link back to X.
//   * The output is deterministic: stable key order, stable sorting, and no
//     run timestamps except `checkedOn` (the UTC date of the last full
//     check, which changes at most once a day; the midday check leaves it
//     as it is). An unchanged X gives a
//     byte-identical file, so the workflow has nothing to commit and the
//     site is not rebuilt.
//   * Nothing in the repo is touched until every X request succeeded. On
//     any failure the last synced posts stay exactly as they were.
//   * The token is never printed.
//
// Plain Node 20+, no required dependencies. `sharp` is optional: when it can
// be loaded, pictures are converted to WebP (max 1600px); otherwise the
// original bytes are saved as they came.
//
// Environment:
//   X_BEARER_TOKEN   Bearer Token of the owner's X developer app (required;
//                    exits 0 quietly when missing so un-set-up repos don't
//                    fail)
//   X_USERNAME       the account to read, e.g. "aethy" ("@aethy" or the
//                    profile link work too). X_USERNAME_SECRET is read as a
//                    fallback, for workflows that keep the name in a secret.
//   X_MAX_POSTS      how many of the latest posts to look at and keep
//                    (default 20, at most 100; X hands over at least 5)
//   X_ONLY_MEDIA     "1" (default) keeps only posts with a photo, video or
//                    GIF; "0" keeps text-only posts too
//   X_FORCE_FULL     "1"/"true" does a full check now
//   X_ALLOW_EMPTY    "1" lets a zero-post answer wipe an existing list
//   X_API_BASE       default https://api.x.com (tests point this at a local
//                    mock)
//   X_SHARP_DIR      folder holding node_modules/sharp, if sharp is
//                    installed outside the repo
//   X_SYNC_ROOT      repo root override (tests)
//   X_SYNC_NOW       override for the current time, e.g. "2026-11-28" or
//                    "2026-11-28T12:17:00Z" (tests)

import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// ---------------------------------------------------------------- settings

const X_API = "https://api.x.com";
const X_SITE = "https://x.com";
const SETUP_DOC = "docs/x-setup.md";

const API_USER_AGENT = "x-site-sync/1.0 (static site post sync; Node.js)";

const DEFAULT_MAX_POSTS = 20;
// One request per run, and X's own limits for `max_results` are 5 to 100.
const API_MIN_RESULTS = 5;
const API_MAX_RESULTS = 100;

const MEDIA_FIELDS = "media_key,type,url,preview_image_url,width,height,alt_text";
// X is renaming "tweet" to "post" in its API. Its reference page for this
// endpoint lists `post.fields` / `note_post`, its general guide still says
// `tweet.fields` / `note_tweet`. Which one a given account's API accepts
// could not be checked without a paid developer account, so each spelling is
// tried in turn whenever X answers "bad request" (HTTP 400, never charged).
// The long text of a post (over 280 characters) is the `note_*` field; the
// last entry does without it.
const POST_FIELDS = "created_at,possibly_sensitive,attachments,entities,text";
const FIELD_SPELLINGS = [
  { param: "tweet.fields", fields: `${POST_FIELDS},note_tweet` },
  { param: "post.fields", fields: `${POST_FIELDS},note_post` },
  { param: "tweet.fields", fields: POST_FIELDS },
];

const API_TIMEOUT_MS = 30_000;
const IMAGE_TIMEOUT_MS = 60_000;
const MAX_SERVER_RETRIES = 3; // 5xx and network errors
const MAX_RATE_LIMIT_RETRIES = 5; // 429
const MAX_RATE_LIMIT_WAIT_S = 120;

// The second full check of the day happens in this UTC hour (the workflow
// runs at minutes 17 and 47, so it gets two chances). It needs no memory of
// its own: X charges for the same post only once per UTC day, so reading
// the same posts again costs nothing extra, and an unchanged answer leaves
// the file byte-identical.
const MIDDAY_CHECK_HOUR = 12;

const IMAGE_MAX_SIDE = 1600;
const WEBP_QUALITY = 82;
const MAX_MEDIA_PER_POST = 8; // X allows 4 today
const MAX_DOWNLOAD_BYTES = 40 * 1024 * 1024;
// Cloudflare refuses single files over 25 MiB; stay well under it.
const MAX_SAVED_BYTES = 20 * 1024 * 1024;

const MEDIA_TYPES = ["photo", "video", "animated_gif"];
const IMAGE_EXTENSIONS = ["webp", "jpg", "png", "gif", "avif"];
const POST_ID = /^\d{1,19}$/;
const USERNAME = /^[A-Za-z0-9_]{1,15}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OUR_IMAGE_FILE = new RegExp(`^\\d{1,19}-\\d+\\.(?:${IMAGE_EXTENSIONS.join("|")})$`);

// ----------------------------------------------------------------- helpers

/** An error whose message is safe and meant to be read by the site owner. */
export class SyncError extends Error {}

const secrets = new Set();
function remember(secret) {
  if (typeof secret !== "string" || secret.length < 4) return;
  secrets.add(secret);
  // Bearer tokens often contain %-escapes; cover both ways of writing them.
  try {
    const decoded = decodeURIComponent(secret);
    if (decoded.length >= 4) secrets.add(decoded);
  } catch {
    /* not %-encoded */
  }
  secrets.add(encodeURIComponent(secret));
}
function redact(text) {
  let out = String(text);
  for (const s of secrets) out = out.split(s).join("***");
  return out;
}
function say(message) {
  console.log(redact(message));
}
function warn(message) {
  console.warn(redact(`warning: ${message}`));
}

function env(name) {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}
function envFlag(name) {
  return /^(1|true|yes|on)$/i.test(env(name));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function backoffMs(attempt) {
  const base = Number(env("X_SYNC_BACKOFF_MS")) || 2000;
  return base * 2 ** (attempt - 1);
}

async function exists(file) {
  try {
    const stat = await fs.stat(file);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

function toHttpUrl(value, base) {
  if (typeof value !== "string" || !value.trim()) return null;
  let raw = value.trim();
  if (raw.startsWith("//")) raw = `https:${raw}`;
  try {
    const url = base ? new URL(raw, base) : new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** Something X said, as one short harmless line (for error messages). */
function cleanLine(value, max = 200) {
  const line = String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

function compareIds(a, b) {
  if (a.length !== b.length) return a.length - b.length;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Newest first; for the same moment, the higher id first. */
function newestFirst(a, b) {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return compareIds(b.id, a.id);
}

/** "@Name", "Name" or a profile link -> "Name"; "" when it is not a valid X name. */
export function parseUsername(value) {
  let name = String(value ?? "").trim();
  const link = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]+)(?:[/?#].*)?$/i.exec(name);
  if (link) name = link[1];
  name = name.replace(/^@/, "");
  return USERNAME.test(name) ? name : "";
}

// -------------------------------------------------------------- text tools

function pointsAtOwnMedia(entity, postId) {
  if (typeof entity.media_key === "string" && entity.media_key) return true;
  if (typeof entity.display_url === "string" && /^pic\.(?:x|twitter)\.com\//i.test(entity.display_url)) return true;
  if (typeof entity.expanded_url === "string") {
    const own = new RegExp(`^https?://(?:www\\.)?(?:x|twitter)\\.com/[^/]+/status/${postId}/(?:photo|video)/\\d+`, "i");
    if (own.test(entity.expanded_url)) return true;
  }
  return false;
}

/**
 * The text of a post as it is shown on X: short t.co links are replaced by
 * the links they stand for, the trailing t.co link that only points at the
 * post's own media is dropped, and X's escaping of & < > is undone.
 * Nothing else is changed.
 */
export function displayText(raw, urlEntities, postId) {
  let text = String(raw ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  const seen = new Set();
  for (const entity of Array.isArray(urlEntities) ? urlEntities : []) {
    if (!entity || typeof entity !== "object") continue;
    const short = entity.url;
    if (typeof short !== "string" || !/^https?:\/\/t\.co\/[A-Za-z0-9]+$/i.test(short) || seen.has(short)) continue;
    seen.add(short);
    if (pointsAtOwnMedia(entity, postId) && text.trimEnd().endsWith(short)) {
      text = text.trimEnd().slice(0, -short.length).trimEnd();
      continue;
    }
    const full = toHttpUrl(entity.expanded_url);
    if (!full) continue; // X did not say where it leads: leave the link alone
    const pattern = new RegExp(`${short.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`, "g");
    text = text.replace(pattern, () => entity.expanded_url.trim());
  }
  return text;
}

/** Post ids carry their own creation time; used only if X sends no date. */
function timeFromId(id) {
  try {
    return new Date(Number((BigInt(id) >> 22n) + 1288834974657n)).toISOString();
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ image tools

export function sniffImage(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  const head = buffer.subarray(0, 12).toString("latin1");
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "gif";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "webp";
  if (head.slice(4, 8) === "ftyp" && /^avi[fs]$/.test(head.slice(8, 12))) return "avif";
  return null;
}

/** Width and height read from the file itself (no library), or null. */
export function imageSize(buffer, kind = sniffImage(buffer)) {
  try {
    if (kind === "png" && buffer.length >= 24) {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    if (kind === "gif" && buffer.length >= 10) {
      return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
    }
    if (kind === "webp" && buffer.length >= 30) {
      const chunk = buffer.subarray(12, 16).toString("latin1");
      if (chunk === "VP8X") return { width: buffer.readUIntLE(24, 3) + 1, height: buffer.readUIntLE(27, 3) + 1 };
      if (chunk === "VP8 ") return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
      if (chunk === "VP8L") {
        const bits = buffer.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
    if (kind === "jpg") {
      let at = 2;
      while (at + 9 < buffer.length) {
        if (buffer[at] !== 0xff) {
          at++;
          continue;
        }
        const marker = buffer[at + 1];
        if (marker === 0xff) {
          at++;
          continue;
        }
        if ((marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) {
          at += 2;
          continue;
        }
        const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
        if (isFrame) return { width: buffer.readUInt16BE(at + 7), height: buffer.readUInt16BE(at + 5) };
        at += 2 + buffer.readUInt16BE(at + 2);
      }
    }
  } catch {
    /* fall through */
  }
  return null;
}

async function loadSharp() {
  if (envFlag("X_SYNC_NO_SHARP")) return null;
  const direct = await import("sharp").catch(() => null);
  if (direct) return direct.default ?? direct;
  const dir = env("X_SHARP_DIR");
  if (dir) {
    try {
      return createRequire(path.join(path.resolve(dir), "noop.cjs"))("sharp");
    } catch {
      /* fall through: save originals */
    }
  }
  return null;
}

/** bytes -> { data, ext, width, height } ready to save, or null when it should be skipped. */
async function prepareImage(buffer, sharp) {
  const kind = sniffImage(buffer);
  if (!kind) return null; // not an image we understand (e.g. an error page)
  if (sharp) {
    try {
      const meta = await sharp(buffer, { animated: true }).metadata();
      const animated = (meta.pages ?? 1) > 1;
      if (!animated) {
        const { data, info } = await sharp(buffer)
          .rotate() // apply the camera's orientation, then drop metadata
          .resize({ width: IMAGE_MAX_SIDE, height: IMAGE_MAX_SIDE, fit: "inside", withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY })
          .toBuffer({ resolveWithObject: true });
        return { data, ext: "webp", width: info.width, height: info.height };
      }
      // Animated images are kept as they are so they keep moving.
    } catch {
      /* fall through: keep the original bytes */
    }
  }
  if (buffer.length > MAX_SAVED_BYTES) return null;
  const size = imageSize(buffer, kind);
  return { data: buffer, ext: kind, width: size?.width ?? 0, height: size?.height ?? 0 };
}

async function download(url, { timeout, userAgent, accept, maxBytes }) {
  const response = await fetch(url, {
    headers: { "User-Agent": userAgent, Accept: accept },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    await response.arrayBuffer().catch(() => {});
    return { status: response.status, data: null };
  }
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) {
    await response.body?.cancel().catch(() => {});
    return { status: response.status, data: null };
  }
  if (!response.body) return { status: response.status, data: null };
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) return { status: response.status, data: null }; // a cut-off image is useless
    chunks.push(chunk);
  }
  return { status: response.status, data: Buffer.concat(chunks) };
}

/** Picture links must be https (plain http is only allowed for a local test API). */
function allowedImageUrl(config, value) {
  const url = toHttpUrl(value);
  if (!url) return null;
  if (url.protocol === "https:") return url;
  return url.host === new URL(config.apiBase).host ? url : null;
}

/**
 * The addresses to try for a picture, best first. X's photo links look like
 * https://pbs.twimg.com/media/<name>.jpg and give a medium-sized picture;
 * <name>?format=jpg&name=large is X's documented way to ask for the large
 * one. If that is refused, the plain link is used.
 */
function pictureAddresses(config, url, type) {
  const plain = url.href;
  if (type !== "photo" || url.search) return [plain];
  const onX = url.hostname === "pbs.twimg.com" || url.host === new URL(config.apiBase).host;
  const match = /^(\/media\/[^/.]+)\.(jpe?g|png|webp)$/i.exec(url.pathname);
  if (!onX || !match) return [plain];
  const format = match[2].toLowerCase() === "jpeg" ? "jpg" : match[2].toLowerCase();
  return [`${url.origin}${match[1]}?format=${format}&name=large`, plain];
}

// ------------------------------------------------------------------- X API

/** The "problem" X describes in an error answer, as { type, title, detail }. */
function readProblem(body) {
  const source = body && typeof body === "object" ? body : {};
  const first = Array.isArray(source.errors) && source.errors[0] && typeof source.errors[0] === "object" ? source.errors[0] : {};
  const pick = (key) => (typeof source[key] === "string" ? source[key] : typeof first[key] === "string" ? first[key] : "");
  return { type: pick("type"), title: pick("title"), detail: pick("detail") || pick("message") };
}

function problemNote(body) {
  const { title, detail } = readProblem(body);
  const text = cleanLine(detail || title);
  return text ? ` X says: "${text}"` : "";
}

/** Out of credits, or a spending limit / usage cap was reached. */
function isCreditProblem(status, body) {
  if (status === 402) return true;
  if (status !== 403 && status !== 429) return false;
  const { type, title, detail } = readProblem(body);
  return /credit|usage-capped|usage ?cap|spend(ing)? ?(cap|limit)|billing/i.test(`${type} ${title} ${detail}`);
}

function createApi(config) {
  /** GET a JSON document. `tolerate` lists statuses returned to the caller instead of thrown. */
  async function get(url, { tolerate = [] } = {}) {
    let serverTries = 0;
    let rateTries = 0;
    for (;;) {
      let response;
      try {
        response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${config.token}`,
            Accept: "application/json",
            "User-Agent": API_USER_AGENT,
          },
          signal: AbortSignal.timeout(API_TIMEOUT_MS),
        });
      } catch {
        if (++serverTries > MAX_SERVER_RETRIES) {
          throw new SyncError("Could not reach X (network problem or timeout). Site left unchanged; the next run will try again.");
        }
        await sleep(backoffMs(serverTries));
        continue;
      }
      const status = response.status;

      if (status >= 500) {
        await response.arrayBuffer().catch(() => {});
        if (++serverTries > MAX_SERVER_RETRIES) {
          throw new SyncError(`X is having trouble right now (HTTP ${status}). Site left unchanged; the next run will try again.`);
        }
        await sleep(backoffMs(serverTries));
        continue;
      }

      const body = await response.json().catch(() => null);

      if (status === 401) {
        throw new SyncError(
          `X rejected the Bearer Token (it was regenerated, revoked or not pasted completely). Paste a new one into the GitHub secret X_BEARER_TOKEN -- see ${SETUP_DOC}. Site left unchanged.`,
        );
      }

      if (isCreditProblem(status, body)) {
        throw new SyncError(
          `X says your developer account is out of credits or has reached its spending limit (HTTP ${status}). Add credits at console.x.com -- see ${SETUP_DOC}. Site left unchanged; it keeps the posts it already had.`,
        );
      }

      if (status === 429) {
        // X says when the limit resets (a clock time in seconds), not how long to wait.
        const reset = Number(response.headers.get("x-rate-limit-reset"));
        const fromReset = reset > 0 ? Math.max(1, Math.ceil(reset - Date.now() / 1000)) : 0;
        const fromHeader = Number(response.headers.get("retry-after"));
        const wait = fromReset > 0 ? fromReset : fromHeader > 0 ? fromHeader : 5 * (rateTries + 1);
        if (++rateTries > MAX_RATE_LIMIT_RETRIES || wait > MAX_RATE_LIMIT_WAIT_S) {
          throw new SyncError(
            "X asked us to slow down for longer than this run can wait. Site left unchanged; the next run will try again.",
          );
        }
        await sleep(Math.ceil(wait * 1000) + 250);
        continue;
      }

      if (tolerate.includes(status)) return { status, body };

      if (status === 403) {
        if (/client IP not allowed/i.test(readProblem(body).detail)) {
          // X's documented answer when the developer account has an IP allowlist.
          throw new SyncError(
            `X refused access because your X developer account only accepts requests from a fixed list of internet addresses (its "IP allowlist" is on), and GitHub's computers are not on it. Remove the rules under Settings -> IP allowlist in the X Developer Console -- see ${SETUP_DOC}. Site left unchanged.`,
          );
        }
        throw new SyncError(
          `X refused access (HTTP 403).${problemNote(body)} The app may not be set up for reading posts yet -- check it against ${SETUP_DOC}. Site left unchanged.`,
        );
      }

      if (status !== 200) {
        throw new SyncError(`X answered with an unexpected error (HTTP ${status}).${problemNote(body)} Site left unchanged.`);
      }

      if (!body || typeof body !== "object") {
        throw new SyncError("X sent an answer that could not be read. Site left unchanged; the next run will try again.");
      }
      return { status, body };
    }
  }

  return { get };
}

function apiUrl(config, pathname, params = {}) {
  const url = new URL(`${config.apiBase}${pathname}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }
  return url.href;
}

/** @name -> { userId, username }. Costs one "user read" at X, so the answer is kept in posts.json. */
async function lookUpAccount(api, config) {
  const { status, body } = await api.get(apiUrl(config, `/2/users/by/username/${encodeURIComponent(config.username)}`), {
    tolerate: [400, 404],
  });
  const data = body?.data && typeof body.data === "object" ? body.data : null;
  const id = data && data.id != null ? String(data.id) : "";
  if (status !== 200 || !POST_ID.test(id)) {
    throw new SyncError(
      `X found no account called @${config.username}.${problemNote(body)} Check the X_USERNAME variable on GitHub -- see ${SETUP_DOC}. Site left unchanged.`,
    );
  }
  const username = typeof data.username === "string" && USERNAME.test(data.username) ? data.username : config.username;
  return { userId: id, username };
}

/**
 * One request for the account's posts, newest first, without replies and
 * reposts. `window` is {} for the latest posts, { since_id } for "only
 * newer than this post" or { start_time } for "only since this moment".
 */
async function fetchPosts(api, config, userId, window) {
  let lastBody = null;
  for (const spelling of FIELD_SPELLINGS) {
    const url = apiUrl(config, `/2/users/${userId}/tweets`, {
      max_results: String(Math.min(API_MAX_RESULTS, Math.max(API_MIN_RESULTS, config.maxPosts))),
      exclude: "replies,retweets",
      ...window,
      [spelling.param]: spelling.fields,
      expansions: "attachments.media_keys",
      "media.fields": MEDIA_FIELDS,
    });
    const { status, body } = await api.get(url, { tolerate: [400] });
    lastBody = body;
    if (status === 400) continue; // not this spelling (see FIELD_SPELLINGS)

    const hasData = Array.isArray(body.data);
    if (body.data !== undefined && body.data !== null && !hasData) {
      throw new SyncError("X sent a list of posts that could not be read. Site left unchanged; the next run will try again.");
    }
    if (!hasData && Array.isArray(body.errors) && body.errors.length > 0) {
      // No posts, only a complaint: a protected, suspended or removed account.
      throw new SyncError(
        `X would not hand over the posts of @${config.username}.${problemNote(body)} If the account is protected (private) or suspended, the site cannot read it. Site left unchanged.`,
      );
    }
    const media = new Map();
    for (const item of Array.isArray(body.includes?.media) ? body.includes.media : []) {
      if (item && typeof item === "object" && typeof item.media_key === "string") media.set(item.media_key, item);
    }
    const posts = (hasData ? body.data : []).filter((item) => item && typeof item === "object" && item.id != null);
    return { posts, media };
  }
  throw new SyncError(`X did not accept the request for posts (HTTP 400).${problemNote(lastBody)} Site left unchanged.`);
}

// ----------------------------------------------------------- building posts

/**
 * One API post -> a draft: the finished text fields plus the pictures still
 * to be fetched. Returns null when the post has no usable id.
 */
export function buildDraft(item, media, username) {
  const id = String(item.id);
  if (!POST_ID.test(id)) return null;

  const created = typeof item.created_at === "string" ? new Date(item.created_at) : null;
  const publishedAt = created && !Number.isNaN(created.getTime()) ? created.toISOString() : timeFromId(id);
  if (!publishedAt) return null;

  // Posts longer than 280 characters carry their full text in a note.
  const note = [item.note_tweet, item.note_post].find((n) => n && typeof n === "object" && typeof n.text === "string" && n.text);
  const text = displayText(note ? note.text : item.text, (note ? note.entities : item.entities)?.urls, id);

  const keys = Array.isArray(item.attachments?.media_keys) ? [...new Set(item.attachments.media_keys)] : [];
  const wanted = [];
  keys.slice(0, MAX_MEDIA_PER_POST).forEach((key, index) => {
    const entry = media.get(key);
    if (!entry || !MEDIA_TYPES.includes(entry.type)) return;
    wanted.push({
      n: index + 1,
      type: entry.type,
      // A video or GIF is represented by its still preview picture only.
      src: entry.type === "photo" ? entry.url : entry.preview_image_url,
      alt: typeof entry.alt_text === "string" ? entry.alt_text : "",
      width: Number.isInteger(entry.width) && entry.width > 0 ? entry.width : 0,
      height: Number.isInteger(entry.height) && entry.height > 0 ? entry.height : 0,
    });
  });

  // An edited post gets a new id; the ids of its earlier versions are listed.
  const history = [item.edit_history_tweet_ids, item.edit_history_post_ids].find(Array.isArray) ?? [];
  const replaces = history.map(String).filter((old) => POST_ID.test(old) && old !== id);

  return {
    id,
    url: `${X_SITE}/${username}/status/${id}`,
    text,
    publishedAt,
    sensitive: item.possibly_sensitive === true,
    wanted,
    replaces,
  };
}

function finishEntry(post, media) {
  return {
    id: post.id,
    url: post.url,
    text: post.text,
    publishedAt: post.publishedAt,
    sensitive: post.sensitive,
    media: media.map((m) => ({ type: m.type, image: m.image, width: m.width, height: m.height, alt: m.alt })),
  };
}

/** A post entry from our own earlier file, checked and put back in our key order (or null). */
function readEntry(post) {
  if (!post || typeof post !== "object") return null;
  const { id, url, text, publishedAt, sensitive } = post;
  if (typeof id !== "string" || !POST_ID.test(id)) return null;
  if (typeof url !== "string" || typeof text !== "string" || typeof publishedAt !== "string") return null;
  if (typeof sensitive !== "boolean" || !Array.isArray(post.media)) return null;
  const pattern = new RegExp(`^/x/${id}-(\\d+)\\.(?:${IMAGE_EXTENSIONS.join("|")})$`);
  const media = [];
  for (const m of post.media) {
    if (!m || typeof m !== "object" || !MEDIA_TYPES.includes(m.type)) return null;
    if (typeof m.image !== "string" || !pattern.test(m.image)) return null;
    if (!Number.isInteger(m.width) || !Number.isInteger(m.height) || typeof m.alt !== "string") return null;
    media.push({ type: m.type, image: m.image, width: m.width, height: m.height, alt: m.alt, n: Number(pattern.exec(m.image)[1]) });
  }
  return { id, url, text, publishedAt, sensitive, media };
}

// ----------------------------------------------------------------- pictures

/**
 * Decides which pictures every post ends up with. Pictures already in
 * public/x are reused; new ones are written to `stagingDir` only -- the
 * repo is not touched here. Returns the finished entries.
 */
async function resolveMedia(config, posts, previousById, sharp, stagingDir) {
  const stats = { downloaded: 0, reused: 0, failed: 0, waiting: 0 };
  const staged = [];
  const entries = [];

  for (const post of posts) {
    const previous = previousById.get(post.id);
    const media = [];

    if (!post.wanted) {
      // Not re-read from X in this run: keep it as it is, minus pictures
      // whose file has gone missing (the next full check fetches them again).
      for (const m of post.media) {
        if (await exists(path.join(config.imageDir, path.basename(m.image)))) {
          media.push(m);
          stats.reused++;
        }
      }
      if (media.length === 0 && post.media.length > 0 && config.onlyMedia) continue;
      entries.push(finishEntry(post, media));
      continue;
    }

    for (const want of post.wanted) {
      const old = previous?.media.find((m) => m.n === want.n && m.type === want.type);
      if (old && (await exists(path.join(config.imageDir, path.basename(old.image))))) {
        media.push({ ...old, alt: want.alt });
        stats.reused++;
        continue;
      }
      const url = allowedImageUrl(config, want.src);
      let prepared = null;
      for (const address of url ? pictureAddresses(config, url, want.type) : []) {
        try {
          const { data } = await download(address, {
            timeout: IMAGE_TIMEOUT_MS,
            userAgent: API_USER_AGENT,
            accept: "image/*",
            maxBytes: MAX_DOWNLOAD_BYTES,
          });
          if (data) prepared = await prepareImage(data, sharp);
        } catch {
          prepared = null;
        }
        if (prepared) break;
      }
      if (!prepared) {
        stats.failed++; // left out; fetched again at the next full check
        continue;
      }
      const name = `${post.id}-${want.n}.${prepared.ext}`;
      await fs.writeFile(path.join(stagingDir, name), prepared.data);
      staged.push(name);
      media.push({
        type: want.type,
        image: `/x/${name}`,
        width: prepared.width || want.width,
        height: prepared.height || want.height,
        alt: want.alt,
      });
      stats.downloaded++;
    }

    if (media.length === 0 && post.wanted.length > 0 && config.onlyMedia) {
      stats.waiting++; // none of its pictures arrived: show it once they do
      continue;
    }
    entries.push(finishEntry(post, media));
  }
  return { entries, staged, stats };
}

// ------------------------------------------------------------------- main

async function readPrevious(config) {
  const empty = { raw: null, username: "", userId: "", checkedOn: "", posts: [] };
  let raw;
  try {
    raw = await fs.readFile(config.dataFile, "utf8");
  } catch {
    return empty;
  }
  try {
    const parsed = JSON.parse(raw);
    const profile = typeof parsed?.profileUrl === "string" ? /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})$/.exec(parsed.profileUrl) : null;
    return {
      raw,
      username: profile ? profile[1] : "",
      userId: typeof parsed?.userId === "string" && POST_ID.test(parsed.userId) ? parsed.userId : "",
      checkedOn: typeof parsed?.checkedOn === "string" && DAY.test(parsed.checkedOn) ? parsed.checkedOn : "",
      posts: (Array.isArray(parsed?.posts) ? parsed.posts : []).map(readEntry).filter(Boolean),
    };
  } catch {
    warn("the existing posts file could not be read; rebuilding it from X.");
    return { ...empty, raw };
  }
}

function readConfig() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(env("X_SYNC_ROOT") || path.join(scriptDir, ".."));
  const rawName = env("X_USERNAME") || env("X_USERNAME_SECRET");
  const wantedPosts = /^\d+$/.test(env("X_MAX_POSTS")) ? Number(env("X_MAX_POSTS")) : DEFAULT_MAX_POSTS;
  const pinned = env("X_SYNC_NOW") ? new Date(env("X_SYNC_NOW")) : null;
  const now = pinned && !Number.isNaN(pinned.getTime()) ? pinned : new Date();
  const config = {
    root,
    dataFile: path.join(root, "content", "x", "posts.json"),
    imageDir: path.join(root, "public", "x"),
    apiBase: (env("X_API_BASE") || X_API).replace(/\/+$/, ""),
    token: env("X_BEARER_TOKEN").replace(/^Bearer\s+/i, ""),
    rawName,
    username: parseUsername(rawName),
    maxPosts: Math.min(API_MAX_RESULTS, Math.max(1, wantedPosts)),
    onlyMedia: env("X_ONLY_MEDIA") === "" ? true : envFlag("X_ONLY_MEDIA"),
    forceFull: envFlag("X_FORCE_FULL"),
    allowEmpty: envFlag("X_ALLOW_EMPTY"),
    today: now.toISOString().slice(0, 10),
    hour: now.getUTCHours(),
  };
  if (wantedPosts > API_MAX_RESULTS) warn(`X_MAX_POSTS is limited to ${API_MAX_RESULTS}; using ${API_MAX_RESULTS}.`);
  remember(env("X_BEARER_TOKEN"));
  remember(config.token);
  return config;
}

export async function main() {
  const config = readConfig();
  if (!config.token) {
    const message = `X sync is not set up yet (no X_BEARER_TOKEN secret), so there is nothing to do. See ${SETUP_DOC}.`;
    say(process.env.GITHUB_ACTIONS ? `::notice title=X sync skipped::${message}` : message);
    return 0;
  }
  if (!toHttpUrl(config.apiBase)) throw new SyncError("X_API_BASE is not a valid web address.");
  if (!config.username) {
    throw new SyncError(
      config.rawName
        ? `X_USERNAME does not look like an X name (letters, numbers and _ only, at most 15, without spaces). Correct the X_USERNAME variable on GitHub -- see ${SETUP_DOC}. Site left unchanged.`
        : `The Bearer Token is there, but the X name is missing. Add your X name as the variable X_USERNAME on GitHub -- see ${SETUP_DOC}. Site left unchanged.`,
    );
  }

  const api = createApi(config);
  const previous = await readPrevious(config);

  // 1. Which account. The numeric id is looked up once and then remembered
  //    in posts.json, because X charges for every lookup.
  const known = previous.userId && previous.username.toLowerCase() === config.username.toLowerCase();
  const account = known ? { userId: previous.userId, username: previous.username } : await lookUpAccount(api, config);
  // Posts and pictures of a different account are never carried over.
  const earlier = previous.userId === account.userId ? previous.posts : [];
  const earlierById = new Map(earlier.map((post) => [post.id, post]));

  // 2. Everything from X first. Nothing is written until this is done.
  //    Full check: the latest posts, at the first run of each UTC day and
  //    again around midday (or when forced, or when there is nothing to
  //    build on). Otherwise: only what is new.
  const firstToday = !known || previous.checkedOn !== config.today;
  const midday = !firstToday && config.hour === MIDDAY_CHECK_HOUR;
  const full = config.forceFull || firstToday || midday;
  let window = {};
  if (!full) {
    const newest = earlier.map((post) => post.id).sort(compareIds).at(-1);
    window = newest ? { since_id: newest } : { start_time: `${previous.checkedOn}T00:00:00Z` };
  }
  const answer = await fetchPosts(api, config, account.userId, window);

  if (full && answer.posts.length === 0 && earlier.length > 0 && !config.allowEmpty) {
    throw new SyncError(
      "X returned no posts at all although the site has some. Assuming a hiccup and leaving the site unchanged. (If the posts really are all gone: Actions -> Sync X posts -> Run workflow, and tick \"My X account really has no posts now\". Outside GitHub: run with X_ALLOW_EMPTY=1.)",
    );
  }

  const drafts = new Map();
  for (const item of answer.posts) {
    const draft = buildDraft(item, answer.media, account.username);
    if (draft && (draft.wanted.length > 0 || !config.onlyMedia)) drafts.set(draft.id, draft);
  }

  // After a full check only posts X has just handed over stay. In between,
  // new posts are added in front of the ones already there.
  const replaced = new Set([...drafts.values()].flatMap((draft) => draft.replaces));
  const candidates = [...drafts.values()];
  if (!full) {
    for (const post of earlier) {
      if (!drafts.has(post.id) && !replaced.has(post.id)) candidates.push(post);
    }
  }
  candidates.sort(newestFirst);
  const chosen = candidates.slice(0, config.maxPosts);

  // 3. Pictures go to a temporary folder outside the repo.
  const sharp = await loadSharp();
  const stagingDir = await fs.mkdtemp(path.join(os.tmpdir(), "x-sync-"));
  try {
    const { entries, staged, stats } = await resolveMedia(config, chosen, earlierById, sharp, stagingDir);

    // 4. Only now touch the repo: clear out pictures that no longer belong
    //    to any post, put the new ones in place, then write the list.
    const output = `${JSON.stringify(
      {
        profileUrl: `${X_SITE}/${account.username}`,
        userId: account.userId,
        checkedOn: full ? config.today : previous.checkedOn,
        posts: entries,
      },
      null,
      2,
    )}\n`;
    await fs.mkdir(config.imageDir, { recursive: true });
    await fs.mkdir(path.dirname(config.dataFile), { recursive: true });

    const keep = new Set();
    for (const entry of entries) for (const item of entry.media) keep.add(path.basename(item.image));

    let removed = 0;
    for (const name of await fs.readdir(config.imageDir)) {
      if (OUR_IMAGE_FILE.test(name) && !keep.has(name)) {
        await fs.rm(path.join(config.imageDir, name), { force: true });
        removed++;
      }
    }
    for (const name of staged) {
      await fs.copyFile(path.join(stagingDir, name), path.join(config.imageDir, name));
    }
    const listChanged = output !== previous.raw;
    if (listChanged) {
      const temporary = `${config.dataFile}.tmp`;
      await fs.writeFile(temporary, output);
      await fs.rename(temporary, config.dataFile);
    }

    const added = entries.filter((entry) => !earlierById.has(entry.id)).length;
    const gone = earlier.filter((post) => !entries.some((entry) => entry.id === post.id)).length;
    say(
      `X sync done (${!full ? "quick check for new posts" : midday && !config.forceFull ? "full midday check" : "full daily check"}): X handed over ${answer.posts.length} posts. ` +
        `On the site: ${entries.length} posts (${added} new, ${gone} removed). ` +
        `Pictures: ${stats.downloaded} downloaded${sharp ? " and converted to WebP" : ""}, ${stats.reused} already here, ` +
        `${removed} removed${stats.failed ? `, ${stats.failed} could not be fetched` : ""}` +
        `${stats.waiting ? ` (${stats.waiting} posts held back until their pictures can be fetched)` : ""}. ` +
        `${listChanged ? "Post list updated." : "Post list unchanged."}`,
    );
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true });
  }
  return 0;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      const message =
        error instanceof SyncError ? error.message : `X sync stopped because of an unexpected problem: ${error?.message ?? error}`;
      const line = redact(message).replace(/\s+/g, " ").trim();
      console.error(process.env.GITHUB_ACTIONS ? `::error title=X sync failed::${line}` : `X sync failed: ${line}`);
      process.exitCode = 1;
    },
  );
}
