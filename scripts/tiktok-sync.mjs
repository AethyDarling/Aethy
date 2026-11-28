#!/usr/bin/env node
// TikTok -> site sync.
//
// Run by .github/workflows/tiktok-sync.yml every 30 minutes. It asks the
// TikTok Display API for the connected account's own public videos and writes:
//
//   content/tiktok/videos.json   the list the site is built from
//   public/tiktok/<id>.<ext>     one cover picture per video
//
// Rules this file must never break:
//   * The output is deterministic: no run timestamps, stable key order,
//     stable sorting, links without tracking parameters. An unchanged TikTok
//     gives a byte-identical file, so the workflow has nothing to commit and
//     the site is not rebuilt.
//   * Nothing in the repo is touched until every TikTok API request
//     succeeded. On any failure the last synced videos stay as they were.
//   * Tokens, the client secret and the authorization code are never printed.
//   * TikTok's refresh token is single use: renewing it makes the old one
//     stop working at once. So a renewal is only attempted when there is a
//     place to save the new pair (TIKTOK_TOKEN_OUT), and the pair is written
//     there before anything else is done with it.
//
// Plain Node 20+, no required dependencies. `sharp` is optional: when it can
// be loaded, covers are converted to WebP (max 720px on the long side);
// otherwise the original bytes are saved as they came.
//
// Modes:
//   node scripts/tiktok-sync.mjs                   sync the videos
//   node scripts/tiktok-sync.mjs --exchange-code   first connection: swap the
//                                                  code from the connect page
//                                                  for tokens (written to
//                                                  TIKTOK_TOKEN_OUT only)
//
// Environment:
//   TIKTOK_ACCESS_TOKEN    short-lived token (2 hours), cached between runs
//   TIKTOK_REFRESH_TOKEN   long-lived token used to get a new access token.
//                          When neither token is set the script prints a
//                          notice and exits 0, so un-set-up repos don't fail.
//   TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET
//                          the TikTok app's credentials (needed to renew)
//   TIKTOK_TOKEN_OUT       file the renewed tokens are written to (JSON,
//                          mode 600, must be outside the repo). Without it
//                          the tokens are never renewed.
//   TIKTOK_MAX_VIDEOS      how many of the newest videos to keep (default 60)
//   TIKTOK_ALLOW_EMPTY     "1" lets a zero-video answer wipe an existing list
//   TIKTOK_FORCE_REFRESH   "1"/"true" downloads every cover again
//   TIKTOK_AUTH_CODE, TIKTOK_REDIRECT_URI
//                          only for --exchange-code
//   TIKTOK_API_BASE        default https://open.tiktokapis.com (tests point
//                          this at a local mock)
//   TIKTOK_SHARP_DIR       folder holding node_modules/sharp, if sharp is
//                          installed outside the repo
//   TIKTOK_SYNC_ROOT       repo root override (tests)

import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// ---------------------------------------------------------------- settings

const TIKTOK_API = "https://open.tiktokapis.com";
const TIKTOK_SITE = "https://www.tiktok.com";
const SETUP_DOC = "docs/tiktok-setup.md";
const RECONNECT = `Connect TikTok again -- see "When the connection stops working" in ${SETUP_DOC}.`;

const API_USER_AGENT = "tiktok-site-sync/1.0 (static site video sync; Node.js)";

// Everything here is covered by the `video.list` permission.
const VIDEO_FIELDS = "id,create_time,cover_image_url,share_url,video_description,title,duration,height,width";
const PAGE_SIZE = 20; // TikTok's maximum per request
const DEFAULT_MAX_VIDEOS = 60;
const MAX_VIDEOS_LIMIT = 2000;
const API_TIMEOUT_MS = 30_000;
const IMAGE_TIMEOUT_MS = 30_000;
const MAX_SERVER_RETRIES = 3; // 5xx and network errors
const MAX_RATE_LIMIT_RETRIES = 4; // 429
const MAX_RATE_LIMIT_WAIT_S = 120;
// TikTok's picture servers may refuse us; stop asking after a few in a row.
const MAX_COVER_FAILURES_IN_A_ROW = 5;

const CAPTION_MAX = 300;
const COVER_MAX_SIDE = 720;
const WEBP_QUALITY = 80;
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024;
const MAX_SAVED_BYTES = 5 * 1024 * 1024;

const IMAGE_EXTENSIONS = ["webp", "jpg", "png", "gif", "avif"];
const SAFE_ID = /^\d{1,32}$/;
const OUR_COVER_FILE = new RegExp(`^(\\d{1,32})\\.(${IMAGE_EXTENSIONS.join("|")})$`);
const USERNAME = /^[A-Za-z0-9_.]{1,64}$/;

// ----------------------------------------------------------------- helpers

/** An error whose message is safe and meant to be read by the site owner. */
export class SyncError extends Error {}

const secrets = new Set();
function remember(secret) {
  if (typeof secret === "string" && secret.length >= 4) secrets.add(secret);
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
  const base = Number(env("TIKTOK_SYNC_BACKOFF_MS")) || 2000;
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

function hostMatches(hostname, list) {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return list.some((entry) => host === entry || host.endsWith(`.${entry}`));
}

// -------------------------------------------------------------- text tools

// Control characters become spaces; zero-width padding is dropped. Zero-width
// joiners are kept: emoji such as family sequences need them.
const CONTROL = /[\u0000-\u001f\u007f]/g;
const ZERO_WIDTH = /[​⁠﻿]/g;

/** Plain text on one line. */
function cleanLine(value) {
  return String(value ?? "").replace(ZERO_WIDTH, "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
}

function graphemes(text) {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

/** At most `max` characters (as JavaScript counts them); "…" marks a cut. Never splits an emoji. */
export function makeCaption(text, max = CAPTION_MAX) {
  if (text.length <= max) return text;
  let cut = "";
  for (const piece of graphemes(text)) {
    if (cut.length + piece.length > max - 1) break;
    cut += piece;
  }
  if (!/\s/.test(text[cut.length] ?? " ")) {
    // We are in the middle of a word: step back to the previous space,
    // unless that would throw away a lot (one very long word).
    const lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > 0 && cut.length - lastSpace <= 40) cut = cut.slice(0, lastSpace);
  }
  return `${cut.replace(/[\s.,;:!?\-–—…]+$/u, "")}…`;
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

async function loadSharp() {
  if (envFlag("TIKTOK_SYNC_NO_SHARP")) return null;
  const direct = await import("sharp").catch(() => null);
  if (direct) return direct.default ?? direct;
  const dir = env("TIKTOK_SHARP_DIR");
  if (dir) {
    try {
      return createRequire(path.join(path.resolve(dir), "noop.cjs"))("sharp");
    } catch {
      /* fall through: save originals */
    }
  }
  return null;
}

/** bytes -> { data, ext } ready to save, or null when it should be skipped. */
async function prepareImage(buffer, sharp) {
  const kind = sniffImage(buffer);
  if (!kind) return null; // not an image we understand (e.g. an error page)
  if (sharp) {
    try {
      // A cover is a still picture: of an animated one only the first frame is kept.
      const data = await sharp(buffer)
        .rotate() // apply the camera's orientation, then drop metadata
        .resize({ width: COVER_MAX_SIDE, height: COVER_MAX_SIDE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer();
      return { data, ext: "webp" };
    } catch {
      /* fall through: keep the original bytes */
    }
  }
  if (buffer.length > MAX_SAVED_BYTES) return null;
  return { data: buffer, ext: kind };
}

async function download(url, { timeout, maxBytes }) {
  const response = await fetch(url, {
    headers: { "User-Agent": API_USER_AGENT, Accept: "image/*" },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok || !response.body) {
    await response.arrayBuffer().catch(() => {});
    return null;
  }
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body.cancel().catch(() => {});
    return null;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) return null; // leaving the loop cancels the rest of the download
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Cover links must be https (plain http is only allowed for a local test API). */
function allowedImageUrl(config, value) {
  const url = toHttpUrl(value);
  if (!url) return null;
  if (url.protocol === "https:") return url;
  return url.host === new URL(config.apiBase).host ? url : null;
}

// ------------------------------------------------------------ TikTok tokens

function errorCode(value) {
  return typeof value === "string" ? value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 40) : "";
}

/** What TikTok said about a refused token request, safe to show. */
function tiktokSaid(result) {
  const parts = [result.error, cleanLine(result.description).slice(0, 200)].filter(Boolean);
  return parts.length ? ` TikTok said: "${parts.join(": ")}".` : "";
}

/**
 * One call to TikTok's token endpoint (first tokens or renewal).
 * Never throws. Returns { kind: "ok", body } | { kind: "network" } |
 * { kind: "server", status } | { kind: "rejected", status, error, description }.
 */
async function tokenRequest(config, form) {
  let tries = 0;
  for (;;) {
    let response;
    try {
      response = await fetch(`${config.apiBase}/v2/oauth/token/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Cache-Control": "no-cache",
          Accept: "application/json",
          "User-Agent": API_USER_AGENT,
        },
        body: new URLSearchParams(form),
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
    } catch {
      if (++tries > MAX_SERVER_RETRIES) return { kind: "network" };
      await sleep(backoffMs(tries));
      continue;
    }
    const body = await response.json().catch(() => null);
    // The token endpoint reports problems as { error: "invalid_grant", ... };
    // it is not documented whether that comes with HTTP 200 or 4xx, so the
    // body decides, not the status.
    const rawError = body && typeof body.error === "object" && body.error ? body.error.code : body?.error;
    const error = errorCode(rawError) === "ok" ? "" : errorCode(rawError);
    if (response.status >= 500 || error === "server_error" || error === "temporarily_unavailable") {
      if (++tries > MAX_SERVER_RETRIES) return { kind: "server", status: response.status };
      await sleep(backoffMs(tries));
      continue;
    }
    if (response.ok && !error && body && typeof body.access_token === "string" && body.access_token) {
      return { kind: "ok", body };
    }
    const description = typeof body?.error_description === "string" ? body.error_description : "";
    return { kind: "rejected", status: response.status, error, description };
  }
}

async function writeTokenFile(config, accessToken, refreshToken) {
  await fs.mkdir(path.dirname(path.resolve(config.tokenOut)), { recursive: true });
  await fs.writeFile(
    config.tokenOut,
    `${JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }, null, 2)}\n`,
    { mode: 0o600 },
  );
  await fs.chmod(config.tokenOut, 0o600);
}

// --------------------------------------------------------------- TikTok API

/**
 * TikTok's video ids are 19-digit numbers, too large for a JavaScript number.
 * The API sends them as text; should it ever send a bare number, quote it
 * before parsing so no digit is lost.
 */
function parseApiJson(text) {
  try {
    return JSON.parse(text.replace(/("id"\s*:\s*)(\d{16,})(\s*[,}])/g, '$1"$2"$3'));
  } catch {
    return null;
  }
}

function createApi(config) {
  let accessToken = config.accessToken;
  let refreshed = false;

  async function refresh() {
    if (refreshed) {
      throw new SyncError(
        `TikTok rejected the access token it had only just issued. ${RECONNECT} Site left unchanged.`,
      );
    }
    if (!config.refreshToken) {
      throw new SyncError(
        `TikTok rejected the access token (it has expired) and there is no TIKTOK_REFRESH_TOKEN secret to renew it with. ${RECONNECT} Site left unchanged.`,
      );
    }
    if (!config.clientKey || !config.clientSecret) {
      throw new SyncError(
        `The TikTok access token has expired and cannot be renewed because the secrets TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET are not both set. Add them as described in ${SETUP_DOC}; the TikTok connection itself is not affected. Site left unchanged.`,
      );
    }
    if (!config.tokenOut) {
      // Renewing now would only burn the refresh token.
      throw new SyncError(
        `The TikTok access token has expired and was not renewed, because the new tokens could not be saved afterwards: the GH_SECRETS_PAT secret is missing or no longer works. Create a new one as described in ${SETUP_DOC}; the TikTok connection itself is not affected. Site left unchanged.`,
      );
    }
    refreshed = true;

    const result = await tokenRequest(config, {
      client_key: config.clientKey,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
      refresh_token: config.refreshToken,
    });
    if (result.kind === "network") {
      throw new SyncError(
        "The TikTok access token has expired and TikTok could not be reached to renew it. Site left unchanged; the next run will try again.",
      );
    }
    if (result.kind === "server") {
      throw new SyncError(
        `The TikTok access token has expired and TikTok is having trouble renewing it right now (HTTP ${result.status}). Site left unchanged; the next run will try again.`,
      );
    }
    if (result.kind === "rejected") {
      if (result.error === "invalid_client") {
        throw new SyncError(
          `TikTok did not accept the app's Client key and Client secret, so the connection could not be renewed. Check the secrets TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET -- see ${SETUP_DOC}. Site left unchanged.`,
        );
      }
      throw new SyncError(
        `TikTok would not renew the connection (it has run out, was replaced, or access was removed in the TikTok app).${tiktokSaid(result)} ${RECONNECT} Site left unchanged.`,
      );
    }

    const body = result.body;
    const newRefresh =
      typeof body.refresh_token === "string" && body.refresh_token ? body.refresh_token : config.refreshToken;
    remember(body.access_token);
    remember(newRefresh);
    // Save first, use second: the old refresh token is now dead, so the new
    // pair must reach the workflow even if something later in this run fails.
    await writeTokenFile(config, body.access_token, newRefresh);
    accessToken = body.access_token;
    say("TikTok access token had expired; renewed it automatically.");
  }

  /** POST a JSON body, get a JSON document back. Renews the token once if TikTok says it is no longer valid. */
  async function post(url, payload) {
    let serverTries = 0;
    let rateTries = 0;
    for (;;) {
      if (!accessToken) await refresh(); // no cached access token: get one first

      let response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            Accept: "application/json",
            "User-Agent": API_USER_AGENT,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(API_TIMEOUT_MS),
        });
      } catch {
        if (++serverTries > MAX_SERVER_RETRIES) {
          throw new SyncError(
            "Could not reach TikTok (network problem or timeout). Site left unchanged; the next run will try again.",
          );
        }
        await sleep(backoffMs(serverTries));
        continue;
      }

      const body = parseApiJson(await response.text().catch(() => ""));
      // TikTok answers { data: ..., error: { code, message, log_id } };
      // code is "ok" when the request worked.
      const code = errorCode(body?.error?.code);

      if (code === "scope_not_authorized" || code === "scope_permission_missed") {
        throw new SyncError(
          `TikTok says this connection is not allowed to read the video list (the permission was not granted when connecting). Connect again and leave every permission switched on -- see ${SETUP_DOC}. Site left unchanged.`,
        );
      }

      if (response.status === 401 || code === "access_token_invalid") {
        await refresh();
        continue;
      }

      if (response.status === 429 || code === "rate_limit_exceeded") {
        const fromHeader = Number(response.headers.get("retry-after"));
        const waitMs = fromHeader > 0 ? fromHeader * 1000 : backoffMs(rateTries + 1) * 5;
        if (++rateTries > MAX_RATE_LIMIT_RETRIES || waitMs > MAX_RATE_LIMIT_WAIT_S * 1000) {
          throw new SyncError(
            "TikTok asked us to slow down for longer than this run can wait. Site left unchanged; the next run will try again.",
          );
        }
        await sleep(Math.ceil(waitMs));
        continue;
      }

      if (response.status >= 500 || code === "internal_error") {
        if (++serverTries > MAX_SERVER_RETRIES) {
          throw new SyncError(
            `TikTok is having trouble right now (HTTP ${response.status}). Site left unchanged; the next run will try again.`,
          );
        }
        await sleep(backoffMs(serverTries));
        continue;
      }

      if (response.status === 403) {
        throw new SyncError(
          `TikTok refused access (HTTP 403). The TikTok app may not be allowed to use the Display API for this account -- see ${SETUP_DOC}. Site left unchanged.`,
        );
      }

      if (!response.ok || (code && code !== "ok")) {
        throw new SyncError(
          `TikTok answered with an unexpected error (HTTP ${response.status}${code && code !== "ok" ? `, "${code}"` : ""}). Site left unchanged.`,
        );
      }

      if (!body || typeof body !== "object") {
        throw new SyncError("TikTok sent an answer that could not be read. Site left unchanged; the next run will try again.");
      }
      return body;
    }
  }

  return { post };
}

/** The newest videos of the connected account, at least `maxVideos` of them when there are that many. */
async function fetchVideos(api, config) {
  const url = `${config.apiBase}/v2/video/list/?fields=${VIDEO_FIELDS}`;
  const unreadable = () =>
    new SyncError("TikTok sent a list of videos that could not be read. Site left unchanged; the next run will try again.");

  const videos = new Map();
  const maxPages = Math.ceil(config.maxVideos / PAGE_SIZE) + 20;
  let cursor;
  for (let page = 1; ; page++) {
    if (page > maxPages) {
      throw new SyncError("TikTok kept sending more pages of videos than expected. Site left unchanged.");
    }
    const body = await api.post(url, cursor === undefined ? { max_count: PAGE_SIZE } : { max_count: PAGE_SIZE, cursor });
    const data = body.data;
    if (!data || typeof data !== "object" || !Array.isArray(data.videos)) throw unreadable();
    for (const item of data.videos) {
      if (item && typeof item === "object" && item.id != null) {
        const id = String(item.id);
        if (!videos.has(id)) videos.set(id, item);
      }
    }
    if (videos.size >= config.maxVideos) break; // newest first: we have enough
    if (data.has_more !== true) break;
    // "cursor" is a time in milliseconds: the next page holds older videos.
    const next = typeof data.cursor === "string" && /^\d+$/.test(data.cursor) ? Number(data.cursor) : data.cursor;
    if (!Number.isSafeInteger(next) || next < 0 || next === cursor) throw unreadable();
    cursor = next;
  }
  return [...videos.values()];
}

// ---------------------------------------------------------- building videos

function compareIds(a, b) {
  if (a.length !== b.length) return a.length - b.length;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Newest first; for the same moment, the higher id first. */
function newestFirst(a, b) {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return compareIds(b.id, a.id);
}

function wholeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

/**
 * TikTok's share link looks like
 *   https://www.tiktok.com/@name/video/7301234567890123456?utm_campaign=...&utm_source=<client key>
 * Only the tidy part is kept: the tracking parameters would change the file
 * for no reason and would put the app's client key on the site.
 */
export function parseShareUrl(value, id) {
  const url = toHttpUrl(value);
  if (!url || !hostMatches(url.hostname, ["tiktok.com"])) return { username: null, url: null };
  const match = /^\/@([^/]+)\/(video|photo)\/(\d+)\/?$/.exec(url.pathname);
  if (match && match[3] === id && USERNAME.test(match[1])) {
    return { username: match[1], url: `${TIKTOK_SITE}/@${match[1]}/${match[2]}/${id}` };
  }
  return { username: null, url: `https://${url.host}${url.pathname}` };
}

/** One API video -> a draft, or null when it cannot be listed (unusable id or date). */
export function buildDraft(item) {
  const id = String(item.id);
  if (!SAFE_ID.test(id)) return null;

  let created = Number(item.create_time);
  if (!Number.isFinite(created) || created <= 0) return null;
  if (created > 1e11) created /= 1000; // documented as seconds; tolerate milliseconds
  const published = new Date(Math.round(created) * 1000);
  if (Number.isNaN(published.getTime())) return null;

  const share = parseShareUrl(item.share_url, id);
  return {
    id,
    username: share.username,
    url: share.url,
    caption: makeCaption(cleanLine(item.video_description) || cleanLine(item.title)),
    publishedAt: published.toISOString(),
    width: wholeNumber(item.width),
    height: wholeNumber(item.height),
    duration: wholeNumber(item.duration),
    coverSource: typeof item.cover_image_url === "string" ? item.cover_image_url : "",
  };
}

function finishEntry(draft, username, cover) {
  const url = draft.url ?? `${TIKTOK_SITE}/@${username ?? ""}/video/${draft.id}`;
  return {
    id: draft.id,
    url,
    caption: draft.caption,
    publishedAt: draft.publishedAt,
    cover,
    width: draft.width,
    height: draft.height,
    duration: draft.duration,
  };
}

// ------------------------------------------------------------------ covers

/** Cover files already in the repo: video id -> file name (WebP preferred). */
async function coversOnDisk(config) {
  const found = new Map();
  const names = await fs.readdir(config.imageDir).catch(() => []);
  const rank = (name) => IMAGE_EXTENSIONS.indexOf(name.slice(name.lastIndexOf(".") + 1));
  for (const name of names.sort((a, b) => rank(a) - rank(b))) {
    const match = OUR_COVER_FILE.exec(name);
    if (!match || found.has(match[1])) continue;
    if (await exists(path.join(config.imageDir, name))) found.set(match[1], name);
  }
  return found;
}

/**
 * Decides which cover every video ends up with. New files are written to
 * `stagingDir` only; the repo is not touched here. TikTok's cover links stop
 * working after six hours, so a cover is downloaded once and then kept.
 */
async function resolveCovers(config, drafts, previousById, sharp, stagingDir) {
  const stats = { downloaded: 0, reused: 0, failed: 0, skipped: 0 };
  const staged = []; // file names inside stagingDir
  const covers = new Map(); // id -> "/tiktok/<file>" or ""
  const onDisk = await coversOnDisk(config);
  let failuresInARow = 0;

  for (const draft of drafts) {
    // Prefer the file the list already points at, if it is really there.
    let current = onDisk.get(draft.id) ?? null;
    const previous = previousById.get(draft.id)?.cover;
    if (typeof previous === "string" && previous.startsWith("/tiktok/")) {
      const name = previous.slice("/tiktok/".length);
      const match = OUR_COVER_FILE.exec(name);
      if (match && match[1] === draft.id && (await exists(path.join(config.imageDir, name)))) current = name;
    }
    const keepCurrent = () => covers.set(draft.id, current ? `/tiktok/${current}` : "");

    if (current && !config.forceRefresh) {
      stats.reused++;
      keepCurrent();
      continue;
    }
    if (failuresInARow >= MAX_COVER_FAILURES_IN_A_ROW) {
      stats.skipped++;
      keepCurrent(); // picked up again on the next run
      continue;
    }

    let prepared = null;
    const url = allowedImageUrl(config, draft.coverSource);
    if (url) {
      try {
        const data = await download(url.href, { timeout: IMAGE_TIMEOUT_MS, maxBytes: MAX_DOWNLOAD_BYTES });
        if (data) prepared = await prepareImage(data, sharp);
      } catch {
        prepared = null;
      }
    }
    if (!prepared) {
      stats.failed++;
      if (url) failuresInARow++;
      keepCurrent();
      continue;
    }
    failuresInARow = 0;
    const name = `${draft.id}.${prepared.ext}`;
    await fs.writeFile(path.join(stagingDir, name), prepared.data);
    staged.push(name);
    covers.set(draft.id, `/tiktok/${name}`);
    stats.downloaded++;
  }
  return { covers, staged, stats };
}

// ------------------------------------------------------------------- main

async function readPrevious(config) {
  let raw;
  try {
    raw = await fs.readFile(config.dataFile, "utf8");
  } catch {
    return { raw: null, byId: new Map(), profileUrl: null };
  }
  const byId = new Map();
  let profileUrl = null;
  try {
    const parsed = JSON.parse(raw);
    for (const video of Array.isArray(parsed?.videos) ? parsed.videos : []) {
      if (video && typeof video.id === "string") byId.set(video.id, video);
    }
    const url = toHttpUrl(parsed?.profileUrl);
    if (url && url.protocol === "https:" && hostMatches(url.hostname, ["tiktok.com"])) profileUrl = url.href;
  } catch {
    warn("the existing videos file could not be read; rebuilding it from TikTok.");
  }
  return { raw, byId, profileUrl };
}

function readConfig() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(env("TIKTOK_SYNC_ROOT") || path.join(scriptDir, ".."));
  const maxVideos = Number(env("TIKTOK_MAX_VIDEOS"));
  const config = {
    root,
    dataFile: path.join(root, "content", "tiktok", "videos.json"),
    imageDir: path.join(root, "public", "tiktok"),
    apiBase: (env("TIKTOK_API_BASE") || TIKTOK_API).replace(/\/+$/, ""),
    accessToken: env("TIKTOK_ACCESS_TOKEN"),
    refreshToken: env("TIKTOK_REFRESH_TOKEN"),
    clientKey: env("TIKTOK_CLIENT_KEY"),
    clientSecret: env("TIKTOK_CLIENT_SECRET"),
    tokenOut: env("TIKTOK_TOKEN_OUT"),
    tokenOutInsideRepo: false,
    maxVideos: Number.isInteger(maxVideos) && maxVideos > 0 ? Math.min(maxVideos, MAX_VIDEOS_LIMIT) : DEFAULT_MAX_VIDEOS,
    forceRefresh: envFlag("TIKTOK_FORCE_REFRESH"),
    allowEmpty: envFlag("TIKTOK_ALLOW_EMPTY"),
  };
  if (config.tokenOut) {
    // Tokens must never land inside the site's own folder.
    const relative = path.relative(root, path.resolve(config.tokenOut));
    if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
      config.tokenOut = "";
      config.tokenOutInsideRepo = true;
    }
  }
  remember(config.accessToken);
  remember(config.refreshToken);
  remember(config.clientSecret);
  remember(config.clientKey);
  if (!toHttpUrl(config.apiBase)) throw new SyncError("TIKTOK_API_BASE is not a valid web address.");
  return config;
}

/** The connect page shows the bare code; be kind if the whole address was pasted instead. */
function readAuthCode() {
  const raw = env("TIKTOK_AUTH_CODE");
  remember(raw);
  let code = raw;
  if (/[?&]code=/.test(raw)) {
    try {
      code = new URL(raw).searchParams.get("code") ?? "";
    } catch {
      code = new URLSearchParams(raw.slice(raw.indexOf("?") + 1)).get("code") ?? "";
    }
  }
  code = code.trim();
  remember(code);
  return code;
}

/** `--exchange-code`: the first tokens, from the code the connect page showed. */
export async function exchangeCode() {
  const config = readConfig();
  const code = readAuthCode();
  const redirectUri = env("TIKTOK_REDIRECT_URI");

  if (!config.clientKey || !config.clientSecret) {
    throw new SyncError(
      `The secrets TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET must both be added before connecting -- see ${SETUP_DOC}. The code was not used.`,
    );
  }
  if (!code) throw new SyncError("No code was given. Paste the code shown by the connect page into the \"code\" box.");
  if (/\s/.test(code)) {
    throw new SyncError("The code contains spaces, so it was not pasted correctly. Use the Copy button on the connect page and paste it again. The code was not used.");
  }
  const redirect = toHttpUrl(redirectUri);
  if (!redirect || redirect.search || redirect.hash) {
    throw new SyncError(
      "The address of the connect page (redirect_uri) is missing or not a plain web address. It must be exactly the one registered in the TikTok app, for example https://aethy.studio/connect/tiktok/ . The code was not used.",
    );
  }
  if (!config.tokenOut) {
    throw new SyncError(
      config.tokenOutInsideRepo
        ? "TIKTOK_TOKEN_OUT points inside the repository; tokens are never written there. The code was not used."
        : "There is nowhere to put the tokens (TIKTOK_TOKEN_OUT is not set). The code was not used.",
    );
  }

  const result = await tokenRequest(config, {
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });
  const again = "Open the connect page again to get a new code and run this once more.";
  if (result.kind === "network") {
    throw new SyncError(`Could not reach TikTok (network problem or timeout). ${again}`);
  }
  if (result.kind === "server") {
    throw new SyncError(`TikTok is having trouble right now (HTTP ${result.status}). Wait a little, then: ${again}`);
  }
  if (result.kind === "rejected") {
    if (result.error === "invalid_client") {
      throw new SyncError(
        `TikTok did not accept the app's Client key and Client secret. Check the secrets TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET -- see ${SETUP_DOC}. Then: ${again}`,
      );
    }
    throw new SyncError(
      `TikTok did not accept the code.${tiktokSaid(result)} A code works only once and only for a few minutes, and the connect page's address must be exactly the one registered in the TikTok app. ${again}`,
    );
  }

  const body = result.body;
  remember(body.access_token);
  remember(body.refresh_token);
  if (typeof body.refresh_token !== "string" || !body.refresh_token) {
    throw new SyncError(`TikTok accepted the code but sent no refresh token, so the connection could not be saved. ${again}`);
  }
  if (typeof body.scope === "string" && body.scope && !body.scope.split(/[,\s]+/).includes("video.list")) {
    throw new SyncError(
      `TikTok connected the account, but without permission to read the video list. ${again} On TikTok's page, leave every permission switched on.`,
    );
  }
  await writeTokenFile(config, body.access_token, body.refresh_token);
  say("TikTok accepted the code. The new tokens are ready to be saved.");
  return 0;
}

export async function main() {
  const config = readConfig();
  if (!config.accessToken && !config.refreshToken) {
    const message = `TikTok sync is not set up yet (no TIKTOK_REFRESH_TOKEN secret), so there is nothing to do. See ${SETUP_DOC}.`;
    say(process.env.GITHUB_ACTIONS ? `::notice title=TikTok sync skipped::${message}` : message);
    return 0;
  }
  if (config.tokenOutInsideRepo) {
    warn("TIKTOK_TOKEN_OUT points inside the repository; automatic token renewal is switched off.");
  }

  const api = createApi(config);

  // 1. Everything from the TikTok API first. Nothing is written until this is done.
  const items = await fetchVideos(api, config);
  const drafts = items
    .map((item) => buildDraft(item))
    .filter(Boolean)
    .sort(newestFirst)
    .slice(0, config.maxVideos);

  const previous = await readPrevious(config);
  if (drafts.length === 0 && previous.byId.size > 0 && !config.allowEmpty) {
    throw new SyncError(
      "TikTok returned no videos at all although the site has some. Assuming a hiccup and leaving the site unchanged. (Run with TIKTOK_ALLOW_EMPTY=1 if the videos really were all removed.)",
    );
  }

  // The account name comes from the newest video's own link.
  const username = drafts.find((draft) => draft.username)?.username ?? null;
  const profileUrl = username ? `${TIKTOK_SITE}/@${username}` : (previous.profileUrl ?? `${TIKTOK_SITE}/`);

  // 2. Covers go to a temporary folder outside the repo.
  const sharp = await loadSharp();
  const stagingDir = await fs.mkdtemp(path.join(os.tmpdir(), "tiktok-sync-"));
  try {
    const { covers, staged, stats } = await resolveCovers(config, drafts, previous.byId, sharp, stagingDir);
    const entries = drafts.map((draft) => finishEntry(draft, username, covers.get(draft.id) ?? ""));

    // 3. Only now touch the repo: clear out covers that no longer belong to
    //    any video, put the new ones in place, then write the list.
    const output = `${JSON.stringify({ profileUrl, videos: entries }, null, 2)}\n`;
    await fs.mkdir(config.imageDir, { recursive: true });
    await fs.mkdir(path.dirname(config.dataFile), { recursive: true });

    const keep = new Set();
    for (const entry of entries) if (entry.cover) keep.add(path.basename(entry.cover));

    let removed = 0;
    for (const name of await fs.readdir(config.imageDir)) {
      if (OUR_COVER_FILE.test(name) && !keep.has(name)) {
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

    const missing = stats.failed + stats.skipped;
    say(
      `TikTok sync done: ${entries.length} videos. ` +
        `Covers: ${stats.downloaded} downloaded${sharp ? " and converted to WebP" : ""}, ${stats.reused} already here, ` +
        `${removed} removed${missing ? `, ${missing} could not be fetched (tried again next time)` : ""}. ` +
        `${listChanged ? "Video list updated." : "Video list unchanged."}`,
    );
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true });
  }
  return 0;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  const exchanging = process.argv.includes("--exchange-code");
  const label = exchanging ? "Connecting TikTok" : "TikTok sync";
  (exchanging ? exchangeCode() : main()).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      const message =
        error instanceof SyncError
          ? error.message
          : `${label} stopped because of an unexpected problem: ${error?.message ?? error}`;
      const line = redact(message).replace(/\s+/g, " ").trim();
      console.error(process.env.GITHUB_ACTIONS ? `::error title=${label} failed::${line}` : `${label} failed: ${line}`);
      process.exitCode = 1;
    },
  );
}
