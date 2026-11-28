#!/usr/bin/env node
// Patreon -> site sync.
//
// Run by .github/workflows/patreon-sync.yml every 30 minutes. It asks the
// Patreon API for every post on the creator's page and writes:
//
//   content/patreon/posts.json   the list the site is built from
//   public/patreon/<id>-<n>.<ext> images of PUBLIC posts only
//
// Rules this file must never break:
//   * A post that is not public ("locked") is written as id, title, url,
//     publishedAt and locked:true -- nothing else. Its text, images and
//     embeds are never written to disk, logged, or fetched.
//   * The output is deterministic: no run timestamps, stable key order,
//     stable sorting. An unchanged Patreon gives a byte-identical file, so
//     the workflow has nothing to commit and the site is not rebuilt.
//   * Nothing in the repo is touched until every Patreon request succeeded.
//     On any failure the last synced posts stay exactly as they were.
//   * Tokens are never printed.
//
// Plain Node 20+, no required dependencies. `sharp` is optional: when it can
// be loaded, images are converted to WebP (max 1600px); otherwise the
// original bytes are saved as they came.
//
// Environment:
//   PATREON_ACCESS_TOKEN   Creator's Access Token (required; exits 0 quietly
//                          when missing so un-set-up repos don't fail)
//   PATREON_REFRESH_TOKEN, PATREON_CLIENT_ID, PATREON_CLIENT_SECRET,
//   PATREON_TOKEN_OUT      optional auto-refresh: on a 401 the token is
//                          refreshed and the new pair is written to the file
//                          named by PATREON_TOKEN_OUT (JSON, mode 600). All
//                          four must be set, because Patreon's refresh token
//                          is single use: refreshing without a place to save
//                          the new pair would only burn it.
//   PATREON_CAMPAIGN_ID    optional, only if the account has several pages
//   PATREON_FORCE_REFRESH  "1"/"true" re-downloads every public image
//   PATREON_PAGE_LOOKUPS   how many public post pages may be read per run to
//                          find a share image (default 30, 0 = never)
//   PATREON_ALLOW_EMPTY    "1" lets a zero-post answer wipe an existing list
//   PATREON_API_BASE       default https://www.patreon.com (tests point this
//                          at a local mock)
//   PATREON_SHARP_DIR      folder holding node_modules/sharp, if sharp is
//                          installed outside the repo
//   PATREON_SYNC_ROOT      repo root override (tests)

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// ---------------------------------------------------------------- settings

const PATREON_SITE = "https://www.patreon.com";
const SETUP_DOC = "docs/patreon-setup.md";

const API_USER_AGENT = "patreon-site-sync/1.0 (static site post sync; Node.js)";
// Used only for reading a public post's public web page (og:image fallback).
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const POST_FIELDS = "title,content,embed_data,embed_url,is_paid,is_public,published_at,url";
const MAX_PAGES = 1000;
const API_TIMEOUT_MS = 30_000;
const IMAGE_TIMEOUT_MS = 60_000;
const PAGE_TIMEOUT_MS = 8_000;
const MAX_SERVER_RETRIES = 3; // 5xx and network errors
const MAX_RATE_LIMIT_RETRIES = 5; // 429
const MAX_RATE_LIMIT_WAIT_S = 120;

const EXCERPT_MAX = 280;
const IMAGE_MAX_SIDE = 1600;
const WEBP_QUALITY = 82;
const MAX_IMAGES_PER_POST = 40;
const MAX_DOWNLOAD_BYTES = 40 * 1024 * 1024;
// Cloudflare refuses single files over 25 MiB; stay well under it.
const MAX_SAVED_BYTES = 20 * 1024 * 1024;
const PAGE_LOOKUPS_PER_RUN = 30;
const PAGE_LOOKUP_RETRY_DAYS = 7;
const PARTIAL_SUFFIX = "-partial";
const REV_VERSION = 1;

const IMAGE_EXTENSIONS = ["webp", "jpg", "png", "gif", "avif"];
const SAFE_ID = /^[A-Za-z0-9_]+$/;
const OUR_IMAGE_FILE = new RegExp(`^[A-Za-z0-9_]+-\\d+\\.(?:${IMAGE_EXTENSIONS.join("|")})$`);

const VIDEO_PROVIDERS = /youtube|vimeo|twitch|dailymotion|streamable/i;
const VIDEO_HOSTS = [
  "youtube.com",
  "youtube-nocookie.com",
  "youtu.be",
  "vimeo.com",
  "twitch.tv",
  "dailymotion.com",
  "dai.ly",
  "streamable.com",
];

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
  const base = Number(env("PATREON_SYNC_BACKOFF_MS")) || 2000;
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

// -------------------------------------------------------------- HTML tools

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’",
  ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", bull: "•", middot: "·",
  copy: "©", reg: "®", trade: "™", deg: "°", times: "×", divide: "÷",
  euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§", para: "¶",
  iexcl: "¡", iquest: "¿", hearts: "♥", larr: "←", rarr: "→",
  uarr: "↑", darr: "↓", frac12: "½", frac14: "¼", frac34: "¾",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å",
  aelig: "æ", ccedil: "ç", egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï", ntilde: "ñ",
  ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö", oslash: "ø",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü", yacute: "ý", yuml: "ÿ",
  szlig: "ß", oelig: "œ",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Auml: "Ä", Aring: "Å",
  AElig: "Æ", Ccedil: "Ç", Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  Igrave: "Ì", Iacute: "Í", Icirc: "Î", Iuml: "Ï", Ntilde: "Ñ",
  Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ouml: "Ö", Oslash: "Ø",
  Ugrave: "Ù", Uacute: "Ú", Ucirc: "Û", Uuml: "Ü", Yacute: "Ý", OElig: "Œ",
};

export function decodeEntities(text) {
  return String(text).replace(/&(#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]*);/g, (whole, body) => {
    if (body[0] === "#") {
      const code = /^#[xX]/.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return "";
      if (code >= 0xd800 && code <= 0xdfff) return "";
      return String.fromCodePoint(code);
    }
    if (Object.hasOwn(NAMED_ENTITIES, body)) return NAMED_ENTITIES[body];
    const lower = body.toLowerCase();
    return Object.hasOwn(NAMED_ENTITIES, lower) ? NAMED_ENTITIES[lower] : whole;
  });
}

function stripHidden(html) {
  return String(html ?? "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, " ");
}

const INVISIBLE = /[\u0000-\u001f\u007f\u200b-\u200d\u2060\ufeff]/g;

/** Plain text on one line (titles are plain text, not HTML). */
function cleanLine(value) {
  return String(value ?? "").replace(INVISIBLE, " ").replace(/\s+/g, " ").trim();
}

/** HTML -> one line of plain text (tags gone, entities decoded, spaces collapsed). */
export function htmlToText(html) {
  return cleanLine(
    decodeEntities(
      stripHidden(html)
        .replace(/<(iframe|svg|video|audio|object)\b[\s\S]*?<\/\1\s*>/gi, " ")
        .replace(
          /<\/?(?:p|div|br|li|ul|ol|h[1-6]|blockquote|pre|tr|td|th|table|figure|figcaption|hr|section|article|header|footer|img)\b[^>]*>/gi,
          " ",
        )
        .replace(/<[^>]*>/g, ""),
    ),
  );
}

export function makeExcerpt(text, max = EXCERPT_MAX) {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  let cut = chars.slice(0, max - 1).join("");
  if (!/\s/.test(chars[max - 1])) {
    // We are in the middle of a word: step back to the previous space,
    // unless that would throw away a lot (one very long word).
    const lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > 0 && cut.length - lastSpace <= 40) cut = cut.slice(0, lastSpace);
  }
  return `${cut.replace(/[\s.,;:!?\-–—…]+$/u, "")}…`;
}

function getAttr(tag, name) {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  if (!match) return null;
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? "").trim();
}

/**
 * Inline images of a post body, in order. `key` is what goes into `rev`:
 * Patreon's own media id when the tag carries one, otherwise just "img".
 * The image URL is never part of it -- Patreon's CDN links are signed and
 * change on every API call.
 */
export function extractImages(html) {
  const found = [];
  const seen = new Set();
  for (const match of stripHidden(html).matchAll(/<img\b[^>]*>/gi)) {
    const src = getAttr(match[0], "src");
    if (!src || /^data:/i.test(src)) continue;
    const mediaId = getAttr(match[0], "data-media-id");
    const identity = mediaId ? `m:${mediaId}` : src.split(/[?#]/)[0];
    if (seen.has(identity)) continue;
    seen.add(identity);
    found.push({ src, key: mediaId ? `m:${mediaId}` : "img" });
    if (found.length >= MAX_IMAGES_PER_POST) break;
  }
  return found;
}

function extractIframeSources(html) {
  const out = [];
  for (const match of stripHidden(html).matchAll(/<iframe\b[^>]*>/gi)) {
    const src = getAttr(match[0], "src");
    if (src) out.push(src);
  }
  return out;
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

/** Returns a tidy video link, or null when the URL is not a video. */
export function normalizeVideoUrl(value) {
  const url = toHttpUrl(value);
  if (!url || !hostMatches(url.hostname, VIDEO_HOSTS)) return null;
  url.protocol = "https:";
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const okId = (id) => (typeof id === "string" && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null);

  if (host === "youtu.be") {
    const id = okId(parts[0]);
    return id ? `https://www.youtube.com/watch?v=${id}` : null;
  }
  if (hostMatches(host, ["youtube.com", "youtube-nocookie.com"])) {
    let id = null;
    if (parts[0] === "watch") id = okId(url.searchParams.get("v"));
    else if (["embed", "shorts", "live", "v"].includes(parts[0])) id = okId(parts[1]);
    if (id) return `https://www.youtube.com/watch?v=${id}`;
    const list = url.searchParams.get("list");
    if (list && /^[A-Za-z0-9_-]+$/.test(list)) return `https://www.youtube.com/playlist?list=${list}`;
    return null; // a channel or other non-video YouTube page
  }
  if (host === "player.vimeo.com" && parts[0] === "video" && /^\d+$/.test(parts[1] ?? "")) {
    return `https://vimeo.com/${parts[1]}`;
  }
  return url.href;
}

function findVideo(attributes, contentHtml) {
  const embedData = attributes.embed_data && typeof attributes.embed_data === "object" ? attributes.embed_data : {};
  const candidates = [attributes.embed_url, embedData.url];
  if (typeof embedData.html === "string") candidates.push(...extractIframeSources(embedData.html));
  candidates.push(...extractIframeSources(contentHtml));
  for (const candidate of candidates) {
    const video = normalizeVideoUrl(candidate);
    if (video) return video;
  }
  // A provider Patreon itself labels as video, on a host we don't list.
  if (typeof embedData.provider === "string" && VIDEO_PROVIDERS.test(embedData.provider)) {
    const url = toHttpUrl(attributes.embed_url);
    if (url) return url.href;
  }
  return null;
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
  if (envFlag("PATREON_SYNC_NO_SHARP")) return null;
  const direct = await import("sharp").catch(() => null);
  if (direct) return direct.default ?? direct;
  const dir = env("PATREON_SHARP_DIR");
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
      const meta = await sharp(buffer, { animated: true }).metadata();
      const animated = (meta.pages ?? 1) > 1;
      if (!animated) {
        const data = await sharp(buffer)
          .rotate() // apply the camera's orientation, then drop metadata
          .resize({ width: IMAGE_MAX_SIDE, height: IMAGE_MAX_SIDE, fit: "inside", withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY })
          .toBuffer();
        return { data, ext: "webp" };
      }
      // Animated images are kept as they are so they keep moving.
    } catch {
      /* fall through: keep the original bytes */
    }
  }
  if (buffer.length > MAX_SAVED_BYTES) return null;
  return { data: buffer, ext: kind };
}

// ------------------------------------------------------------- Patreon API

function createApi(config) {
  let accessToken = config.accessToken;
  let refreshed = false;

  const canRefresh = () =>
    !refreshed && config.refreshToken && config.clientId && config.clientSecret && config.tokenOut;

  async function refresh() {
    refreshed = true;
    let response;
    try {
      response = await fetch(`${config.apiBase}/api/oauth2/token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": API_USER_AGENT,
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: config.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        }),
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
    } catch {
      throw new SyncError(
        "The Patreon access token has expired and Patreon could not be reached to renew it. Site left unchanged; the next run will try again.",
      );
    }
    const body = await response.json().catch(() => null);
    if (!response.ok || !body || typeof body.access_token !== "string" || !body.access_token) {
      throw new SyncError(
        `The Patreon access token has expired and Patreon would not renew it automatically (HTTP ${response.status}). Paste fresh tokens into the GitHub secrets -- see ${SETUP_DOC}. Site left unchanged.`,
      );
    }
    const newRefresh =
      typeof body.refresh_token === "string" && body.refresh_token ? body.refresh_token : config.refreshToken;
    remember(body.access_token);
    remember(newRefresh);
    // Save first, use second: the old refresh token is now dead, so the new
    // pair must reach the workflow even if something later in this run fails.
    await fs.mkdir(path.dirname(path.resolve(config.tokenOut)), { recursive: true });
    await fs.writeFile(
      config.tokenOut,
      `${JSON.stringify({ access_token: body.access_token, refresh_token: newRefresh }, null, 2)}\n`,
      { mode: 0o600 },
    );
    await fs.chmod(config.tokenOut, 0o600);
    accessToken = body.access_token;
    say("Patreon access token had expired; renewed it automatically.");
  }

  /** GET a JSON document. `tolerate` lists statuses returned to the caller instead of thrown. */
  async function get(url, { tolerate = [] } = {}) {
    let serverTries = 0;
    let rateTries = 0;
    for (;;) {
      let response;
      try {
        response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/json",
            "User-Agent": API_USER_AGENT,
          },
          signal: AbortSignal.timeout(API_TIMEOUT_MS),
        });
      } catch {
        if (++serverTries > MAX_SERVER_RETRIES) {
          throw new SyncError(
            "Could not reach Patreon (network problem or timeout). Site left unchanged; the next run will try again.",
          );
        }
        await sleep(backoffMs(serverTries));
        continue;
      }

      if (response.status === 401) {
        await response.arrayBuffer().catch(() => {});
        if (canRefresh()) {
          await refresh();
          continue;
        }
        throw new SyncError(
          `Patreon rejected the access token (it has expired or been replaced). Paste a new one into the GitHub secret PATREON_ACCESS_TOKEN -- see ${SETUP_DOC}. Site left unchanged.`,
        );
      }

      if (response.status === 429) {
        const body = await response.json().catch(() => null);
        const fromBody = Number(body?.errors?.[0]?.retry_after_seconds ?? body?.retry_after_seconds);
        const fromHeader = Number(response.headers.get("retry-after"));
        const wait = fromBody > 0 ? fromBody : fromHeader > 0 ? fromHeader : 5 * (rateTries + 1);
        if (++rateTries > MAX_RATE_LIMIT_RETRIES || wait > MAX_RATE_LIMIT_WAIT_S) {
          throw new SyncError(
            "Patreon asked us to slow down for longer than this run can wait. Site left unchanged; the next run will try again.",
          );
        }
        await sleep(Math.ceil(wait * 1000) + 250);
        continue;
      }

      if (response.status >= 500) {
        await response.arrayBuffer().catch(() => {});
        if (++serverTries > MAX_SERVER_RETRIES) {
          throw new SyncError(
            `Patreon is having trouble right now (HTTP ${response.status}). Site left unchanged; the next run will try again.`,
          );
        }
        await sleep(backoffMs(serverTries));
        continue;
      }

      if (tolerate.includes(response.status)) {
        await response.arrayBuffer().catch(() => {});
        return { status: response.status, body: null };
      }

      if (response.status === 403) {
        await response.arrayBuffer().catch(() => {});
        throw new SyncError(
          `Patreon refused access (HTTP 403). The token may not be allowed to read posts -- create it as described in ${SETUP_DOC}. Site left unchanged.`,
        );
      }

      if (!response.ok) {
        await response.arrayBuffer().catch(() => {});
        throw new SyncError(`Patreon answered with an unexpected error (HTTP ${response.status}). Site left unchanged.`);
      }

      const body = await response.json().catch(() => null);
      if (!body || typeof body !== "object") {
        throw new SyncError("Patreon sent an answer that could not be read. Site left unchanged; the next run will try again.");
      }
      return { status: response.status, body };
    }
  }

  return { get };
}

function apiUrl(config, pathname, params) {
  const url = new URL(`${config.apiBase}${pathname}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }
  return url.href;
}

async function fetchCampaign(api, config) {
  const { body } = await api.get(
    apiUrl(config, "/api/oauth2/v2/campaigns", { "fields[campaign]": "url,vanity" }),
  );
  const campaigns = Array.isArray(body.data) ? body.data.filter((c) => c && c.id != null) : [];
  if (campaigns.length === 0) {
    throw new SyncError(
      `Patreon found no creator page for this token. Make sure the token was created from the creator's own Patreon account -- see ${SETUP_DOC}. Site left unchanged.`,
    );
  }
  let campaign = campaigns[0];
  if (config.campaignId) {
    campaign = campaigns.find((c) => String(c.id) === config.campaignId);
    if (!campaign) {
      throw new SyncError("PATREON_CAMPAIGN_ID does not match any creator page of this token. Site left unchanged.");
    }
  } else if (campaigns.length > 1) {
    warn("this Patreon account has more than one creator page; using the first. Set PATREON_CAMPAIGN_ID to choose.");
  }
  const attributes = campaign.attributes ?? {};
  const fromUrl = toHttpUrl(attributes.url, PATREON_SITE);
  let campaignUrl = PATREON_SITE;
  if (fromUrl) campaignUrl = fromUrl.href;
  else if (typeof attributes.vanity === "string" && /^[A-Za-z0-9_.-]+$/.test(attributes.vanity)) {
    campaignUrl = `${PATREON_SITE}/${attributes.vanity}`;
  }
  return { id: String(campaign.id), campaignUrl };
}

/** Only follow a `links.next` that stays on Patreon (or on the configured API base). */
function trustedNextLink(config, link) {
  const url = toHttpUrl(link, config.apiBase);
  if (!url) return null;
  const base = new URL(config.apiBase);
  if (url.origin === base.origin) return url.href;
  if (url.origin === PATREON_SITE) return `${config.apiBase}${url.pathname}${url.search}`;
  return null;
}

async function fetchAllPosts(api, config, campaignId) {
  const pathname = `/api/oauth2/v2/campaigns/${encodeURIComponent(campaignId)}/posts`;
  let pageSize = config.pageSize;
  const params = (cursor) => ({ "fields[post]": POST_FIELDS, "page[count]": pageSize, "page[cursor]": cursor });

  const posts = new Map();
  const seen = new Set();
  let url = apiUrl(config, pathname, params());
  for (let page = 1; ; page++) {
    if (page > MAX_PAGES) {
      throw new SyncError("Patreon kept sending more pages of posts than expected. Site left unchanged.");
    }
    if (seen.has(url)) break; // Patreon pointed us back at a page we already read
    seen.add(url);

    let result = await api.get(url, { tolerate: page === 1 && pageSize ? [400] : [] });
    if (result.status === 400) {
      // The page size was not accepted: let Patreon use its own default.
      pageSize = "";
      url = apiUrl(config, pathname, params());
      seen.add(url);
      result = await api.get(url);
    }
    const { body } = result;
    if (!Array.isArray(body.data)) {
      throw new SyncError("Patreon sent a list of posts that could not be read. Site left unchanged; the next run will try again.");
    }
    for (const item of body.data) {
      if (item && item.id != null && item.attributes && typeof item.attributes === "object") {
        posts.set(String(item.id), item);
      }
    }
    const cursor = body.meta?.pagination?.cursors?.next;
    if (typeof cursor === "string" && cursor) {
      url = apiUrl(config, pathname, params(cursor));
      continue;
    }
    const next = cursor === undefined ? trustedNextLink(config, body.links?.next) : null;
    if (!next) break;
    url = next;
  }
  return [...posts.values()];
}

// ----------------------------------------------------------- building posts

function compareIds(a, b) {
  const numeric = /^\d+$/.test(a) && /^\d+$/.test(b);
  if (numeric) {
    if (a.length !== b.length) return a.length - b.length;
    return a < b ? -1 : a > b ? 1 : 0;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Newest first; for the same moment, the higher id first. */
function newestFirst(a, b) {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return compareIds(b.id, a.id);
}

/**
 * One API post -> a draft. Returns null for posts that must not be listed
 * (never published, scheduled for later, unusable id).
 */
export function buildDraft(item, now = Date.now()) {
  const id = String(item.id);
  if (!SAFE_ID.test(id)) return null;
  const attributes = item.attributes ?? {};

  if (typeof attributes.published_at !== "string" || !attributes.published_at) return null;
  const published = new Date(attributes.published_at);
  if (Number.isNaN(published.getTime()) || published.getTime() > now) return null;

  const base = {
    id,
    title: cleanLine(attributes.title) || "Untitled",
    url: (toHttpUrl(attributes.url, PATREON_SITE) ?? new URL(`/posts/${id}`, PATREON_SITE)).href,
    publishedAt: published.toISOString(),
  };

  // Anything not explicitly public is treated as locked.
  if (attributes.is_public !== true) return { ...base, locked: true };

  const content = typeof attributes.content === "string" ? attributes.content : "";
  const text = htmlToText(content);
  const sources = extractImages(content);
  const video = findVideo(attributes, content);
  const rev = createHash("sha256")
    .update(
      JSON.stringify([
        REV_VERSION,
        base.title,
        base.url,
        base.publishedAt,
        text,
        sources.map((s) => s.key),
        video,
        typeof attributes.embed_url === "string" ? attributes.embed_url : null,
      ]),
    )
    .digest("hex")
    .slice(0, 12);

  return { ...base, locked: false, excerpt: makeExcerpt(text), video, rev, sources };
}

function finishEntry(draft, images, rev) {
  if (draft.locked) {
    return { id: draft.id, title: draft.title, url: draft.url, publishedAt: draft.publishedAt, locked: true };
  }
  const entry = {
    id: draft.id,
    title: draft.title,
    url: draft.url,
    publishedAt: draft.publishedAt,
    locked: false,
    excerpt: draft.excerpt,
    images,
  };
  if (draft.video) entry.video = draft.video;
  entry.rev = rev;
  return entry;
}

// ------------------------------------------------------------------ images

async function download(url, { timeout, userAgent, accept, maxBytes, keepStart = false }) {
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
  let tooBig = false;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) {
      tooBig = true;
      break; // leaving the loop cancels the rest of the download
    }
    chunks.push(chunk);
  }
  // A cut-off web page still has its <head>; a cut-off image is useless.
  if (tooBig && !keepStart) return { status: response.status, data: null };
  return { status: response.status, data: Buffer.concat(chunks) };
}

/** Image links must be https (plain http is only allowed for a local test API). */
function allowedImageUrl(config, value, base) {
  const url = toHttpUrl(value, base);
  if (!url) return null;
  if (url.protocol === "https:") return url;
  return url.host === new URL(config.apiBase).host ? url : null;
}

const GENERIC_SHARE_IMAGE = /\/meta-image\/|\/p\/campaign\/|\/p\/user\/|\/campaign\/\d+\/|patreon[-_]?logo|\/logo|wordmark|opengraph|og[-_]default|default[-_]?(share|og|image)|placeholder/i;

function looksGenericShareImage(url, postId) {
  const target = `${url.hostname}${url.pathname}`;
  if (url.pathname.includes(`/p/post/${postId}/`)) return false; // this post's own uploaded media
  return GENERIC_SHARE_IMAGE.test(target);
}

/**
 * Best effort: read og:image from a PUBLIC post's public page.
 * Returns { state: "found", url } | { state: "none" } | { state: "error" }.
 * Never throws.
 */
async function lookupShareImage(config, draft) {
  try {
    let pageUrl = draft.url;
    if (config.apiBase !== PATREON_SITE) {
      const original = new URL(draft.url);
      pageUrl = `${config.apiBase}${original.pathname}${original.search}`;
    }
    const { data } = await download(pageUrl, {
      timeout: PAGE_TIMEOUT_MS,
      userAgent: BROWSER_USER_AGENT,
      accept: "text/html,application/xhtml+xml",
      maxBytes: 1024 * 1024,
      keepStart: true,
    });
    if (!data) return { state: "error" };
    const html = data.toString("utf8");
    for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
      const property = getAttr(match[0], "property") ?? getAttr(match[0], "name");
      if (!property || !/^og:image(:secure_url|:url)?$/i.test(property)) continue;
      const url = allowedImageUrl(config, getAttr(match[0], "content"), pageUrl);
      if (!url) continue;
      if (looksGenericShareImage(url, draft.id)) return { state: "none" };
      return { state: "found", url };
    }
    return { state: "none" };
  } catch {
    return { state: "error" };
  }
}

async function previousImagesStillThere(config, previous, id) {
  if (!Array.isArray(previous.images)) return false;
  const pattern = new RegExp(`^/patreon/${id}-\\d+\\.(?:${IMAGE_EXTENSIONS.join("|")})$`);
  for (const image of previous.images) {
    if (typeof image !== "string" || !pattern.test(image)) return false;
    if (!(await exists(path.join(config.imageDir, path.basename(image))))) return false;
  }
  return true;
}

function isRecent(draft, now) {
  return (now - Date.parse(draft.publishedAt)) / 86_400_000 < PAGE_LOOKUP_RETRY_DAYS;
}

/**
 * Decides, for every public post, which images it ends up with. New files
 * are written to `stagingDir` only; the repo is not touched here.
 */
async function resolveImages(config, drafts, previousById, sharp, stagingDir, now) {
  const stats = { downloaded: 0, reused: 0, failed: 0 };
  const staged = []; // file names inside stagingDir
  const entries = [];
  let pageLookups = 0;
  let pageErrorsInARow = 0;

  // Share images are compared by content: the very same picture turning up
  // on two different posts is Patreon's generic card, not the post's art.
  let fingerprints = null; // Map: sha256 of a saved image -> post id
  const fingerprint = (data) => createHash("sha256").update(data).digest("hex");
  async function knownFingerprints() {
    if (fingerprints) return fingerprints;
    fingerprints = new Map();
    const names = await fs.readdir(config.imageDir).catch(() => []);
    for (const name of names) {
      if (!OUR_IMAGE_FILE.test(name)) continue;
      const data = await fs.readFile(path.join(config.imageDir, name)).catch(() => null);
      if (data) fingerprints.set(fingerprint(data), name.slice(0, name.lastIndexOf("-")));
    }
    return fingerprints;
  }

  for (const draft of drafts) {
    if (draft.locked) {
      entries.push(finishEntry(draft));
      continue;
    }
    const previous = previousById.get(draft.id);
    const reusable =
      !config.forceRefresh &&
      previous &&
      previous.locked === false &&
      previous.rev === draft.rev &&
      (await previousImagesStillThere(config, previous, draft.id));
    if (reusable) {
      stats.reused += previous.images.length;
      entries.push(finishEntry(draft, [...previous.images], draft.rev));
      continue;
    }

    let partial = false; // true = try this post again on the next run
    const fromPage = draft.sources.length === 0;
    const wanted = []; // URL objects, in order
    if (!fromPage) {
      for (const source of draft.sources) {
        const url = allowedImageUrl(config, source.src, PATREON_SITE);
        if (url) wanted.push(url);
      }
    } else if (pageErrorsInARow >= 3) {
      // Patreon's website is refusing us (it often blocks automated
      // visitors). Stop asking for this run; only recent posts are retried.
      partial = isRecent(draft, now);
    } else if (pageLookups >= config.pageLookups) {
      partial = true; // out of budget for this run: pick it up next time
    } else {
      if (pageLookups++ > 0) await sleep(250);
      const found = await lookupShareImage(config, draft);
      pageErrorsInARow = found.state === "error" ? pageErrorsInARow + 1 : 0;
      if (found.state === "found") wanted.push(found.url);
      else if (found.state === "error") partial = isRecent(draft, now);
    }

    const images = [];
    for (const url of wanted) {
      let prepared = null;
      try {
        const { data } = await download(url.href, {
          timeout: IMAGE_TIMEOUT_MS,
          userAgent: API_USER_AGENT,
          accept: "image/*",
          maxBytes: MAX_DOWNLOAD_BYTES,
        });
        if (data) prepared = await prepareImage(data, sharp);
      } catch {
        prepared = null;
      }
      if (!prepared) {
        stats.failed++;
        if (!fromPage) partial = true;
        continue;
      }
      if (fromPage) {
        const known = await knownFingerprints();
        const print = fingerprint(prepared.data);
        const owner = known.get(print);
        if (owner !== undefined && owner !== draft.id) continue; // generic share image
        known.set(print, draft.id);
      }
      const name = `${draft.id}-${images.length + 1}.${prepared.ext}`;
      await fs.writeFile(path.join(stagingDir, name), prepared.data);
      staged.push(name);
      images.push(`/patreon/${name}`);
      stats.downloaded++;
    }
    entries.push(finishEntry(draft, images, partial ? `${draft.rev}${PARTIAL_SUFFIX}` : draft.rev));
  }
  return { entries, staged, stats };
}

// ------------------------------------------------------------------- main

async function readPrevious(config) {
  let raw;
  try {
    raw = await fs.readFile(config.dataFile, "utf8");
  } catch {
    return { raw: null, byId: new Map() };
  }
  const byId = new Map();
  try {
    const parsed = JSON.parse(raw);
    for (const post of Array.isArray(parsed?.posts) ? parsed.posts : []) {
      if (post && typeof post.id === "string") byId.set(post.id, post);
    }
  } catch {
    warn("the existing posts file could not be read; rebuilding it from Patreon.");
  }
  return { raw, byId };
}

function readConfig() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(env("PATREON_SYNC_ROOT") || path.join(scriptDir, ".."));
  const pageSize = Number(env("PATREON_PAGE_SIZE"));
  const config = {
    root,
    dataFile: path.join(root, "content", "patreon", "posts.json"),
    imageDir: path.join(root, "public", "patreon"),
    apiBase: (env("PATREON_API_BASE") || PATREON_SITE).replace(/\/+$/, ""),
    accessToken: env("PATREON_ACCESS_TOKEN"),
    refreshToken: env("PATREON_REFRESH_TOKEN"),
    clientId: env("PATREON_CLIENT_ID"),
    clientSecret: env("PATREON_CLIENT_SECRET"),
    tokenOut: env("PATREON_TOKEN_OUT"),
    campaignId: env("PATREON_CAMPAIGN_ID"),
    forceRefresh: envFlag("PATREON_FORCE_REFRESH"),
    allowEmpty: envFlag("PATREON_ALLOW_EMPTY"),
    pageSize: Number.isInteger(pageSize) && pageSize > 0 ? String(pageSize) : "50",
    pageLookups: /^\d+$/.test(env("PATREON_PAGE_LOOKUPS")) ? Number(env("PATREON_PAGE_LOOKUPS")) : PAGE_LOOKUPS_PER_RUN,
  };
  if (config.tokenOut) {
    // Renewed tokens must never land inside the site's own folder.
    const relative = path.relative(root, path.resolve(config.tokenOut));
    if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
      warn("PATREON_TOKEN_OUT points inside the repository; automatic token renewal is switched off.");
      config.tokenOut = "";
    }
  }
  remember(config.accessToken);
  remember(config.refreshToken);
  remember(config.clientSecret);
  return config;
}

export async function main() {
  const config = readConfig();
  if (!config.accessToken) {
    const message = `Patreon sync is not set up yet (no PATREON_ACCESS_TOKEN secret), so there is nothing to do. See ${SETUP_DOC}.`;
    say(process.env.GITHUB_ACTIONS ? `::notice title=Patreon sync skipped::${message}` : message);
    return 0;
  }
  if (!toHttpUrl(config.apiBase)) throw new SyncError("PATREON_API_BASE is not a valid web address.");

  const now = Date.now();
  const api = createApi(config);

  // 1. Everything from Patreon first. Nothing is written until this is done.
  const campaign = await fetchCampaign(api, config);
  const items = await fetchAllPosts(api, config, campaign.id);
  const drafts = items
    .map((item) => buildDraft(item, now))
    .filter(Boolean)
    .sort(newestFirst);
  // Says how many posts Patreon handed over before any are left out, so an
  // empty result can be told apart from "everything was a draft".
  say(
    `Patreon sent ${items.length} post${items.length === 1 ? "" : "s"}` +
      (items.length > drafts.length
        ? `; ${items.length - drafts.length} left out (drafts, scheduled for later, or unreadable).`
        : "."),
  );

  const previous = await readPrevious(config);
  if (drafts.length === 0 && previous.byId.size > 0 && !config.allowEmpty) {
    throw new SyncError(
      "Patreon returned no posts at all although the site has some. Assuming a hiccup and leaving the site unchanged. (Run with PATREON_ALLOW_EMPTY=1 if the posts really were all removed.)",
    );
  }

  // 2. Images of public posts go to a temporary folder outside the repo.
  const sharp = await loadSharp();
  const stagingDir = await fs.mkdtemp(path.join(os.tmpdir(), "patreon-sync-"));
  try {
    const { entries, staged, stats } = await resolveImages(config, drafts, previous.byId, sharp, stagingDir, now);

    // 3. Only now touch the repo: clear out images that no longer belong to
    //    any post, put the new ones in place, then write the list.
    const output = `${JSON.stringify({ campaignUrl: campaign.campaignUrl, posts: entries }, null, 2)}\n`;
    await fs.mkdir(config.imageDir, { recursive: true });
    await fs.mkdir(path.dirname(config.dataFile), { recursive: true });

    const keep = new Set();
    for (const entry of entries) for (const image of entry.images ?? []) keep.add(path.basename(image));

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

    const locked = entries.filter((e) => e.locked).length;
    say(
      `Patreon sync done: ${entries.length} posts (${entries.length - locked} public, ${locked} locked). ` +
        `Images: ${stats.downloaded} downloaded${sharp ? " and converted to WebP" : ""}, ${stats.reused} already here, ` +
        `${removed} removed${stats.failed ? `, ${stats.failed} could not be fetched` : ""}. ` +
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
        error instanceof SyncError
          ? error.message
          : `Patreon sync stopped because of an unexpected problem: ${error?.message ?? error}`;
      const line = redact(message).replace(/\s+/g, " ").trim();
      console.error(process.env.GITHUB_ACTIONS ? `::error title=Patreon sync failed::${line}` : `Patreon sync failed: ${line}`);
      process.exitCode = 1;
    },
  );
}
