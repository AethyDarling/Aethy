// Turns a pasted video link into something the site can embed.
// Pure and framework-free: no DOM, no React, safe to import anywhere
// (content loaders, server components, client components, tests).
//
// Supported: YouTube (watch, youtu.be, shorts, live, embed, m./music.),
// Twitch (VODs, clips, live channels), Vimeo and TikTok (the full
// tiktok.com/@name/video/… address). Anything else comes back as a plain
// link, and anything that is not http(s) comes back as a link with an
// EMPTY url, so a `javascript:` address can never reach an href.

export type ParsedVideo =
  | { provider: "youtube"; id: string; start?: number }
  | { provider: "twitch-video"; id: string } // twitch.tv/videos/123456
  | { provider: "twitch-clip"; id: string } // clips.twitch.tv/Slug, twitch.tv/<channel>/clip/Slug
  | { provider: "twitch-channel"; channel: string } // twitch.tv/<channel> (live)
  // `hash` is the private-link key of an unlisted Vimeo video
  // (vimeo.com/<id>/<hash>); the player refuses to load without it.
  | { provider: "vimeo"; id: string; hash?: string }
  | { provider: "tiktok"; id: string } // tiktok.com/@name/video/7301234567890123456
  | { provider: "link"; url: string }; // anything else: shown as a plain link

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const TWITCH_VIDEO_ID = /^\d{1,20}$/;
const TWITCH_SLUG = /^[A-Za-z0-9_-]{1,120}$/;
const TWITCH_CHANNEL = /^[A-Za-z0-9_]{1,25}$/;
const VIMEO_ID = /^\d{1,20}$/;
const VIMEO_HASH = /^[0-9a-f]{6,40}$/i;
const TIKTOK_ID = /^\d{1,25}$/;

// First path segments on twitch.tv that are site pages, not channels.
const TWITCH_RESERVED = new Set([
  "directory", "videos", "video", "clip", "clips", "settings", "subscriptions",
  "inventory", "drops", "wallet", "friends", "following", "search", "login",
  "signup", "logout", "downloads", "jobs", "store", "turbo", "prime", "bits",
  "p", "u", "popout", "embed", "moderator", "team", "teams", "collections",
  "event", "events", "broadcast", "dashboard", "payments", "privacy",
  "legal", "partner", "creatorcamp", "user", "activate", "annual-recap",
]);

// Sub-pages of a channel that still mean "this channel".
const TWITCH_CHANNEL_TABS = new Set(["videos", "clips", "about", "schedule", "home"]);

const VIMEO_PREFIXES = new Set(["channels", "groups", "album", "showcase", "ondemand", "manage"]);

// Parses a pasted address into an http(s) URL, or null. Accepts links
// pasted without a scheme ("youtu.be/…", "www.twitch.tv/…").
function toHttpUrl(input: string): URL | null {
  let raw = input.trim().replace(/^<+|>+$/g, "");
  if (!raw) return null;
  if (raw.startsWith("//")) {
    raw = `https:${raw}`;
  } else if (!/^https?:\/\//i.test(raw) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#:]|$)/i.test(raw)) {
    raw = `https://${raw}`;
  }
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (!u.hostname) return null;
  return u;
}

function segments(u: URL): string[] {
  return u.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
}

// "90", "90s", "1m30s", "1h2m3s", "1m30" and "1:30" → seconds.
function parseStart(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  if (!v) return undefined;

  let total: number;
  if (/^\d+(:\d{1,2}){1,2}$/.test(v)) {
    total = v.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
  } else {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(v);
    if (!m) return undefined;
    total = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  }
  if (!Number.isSafeInteger(total) || total <= 0) return undefined;
  return total;
}

function parseYouTube(host: string, u: URL): ParsedVideo | null {
  const segs = segments(u);
  let id: string | undefined;

  if (host === "youtu.be") {
    id = segs[0];
  } else {
    const head = segs[0];
    if (head === "watch" || head === undefined) {
      id = u.searchParams.get("v") ?? (head === "watch" ? segs[1] : undefined);
    } else if (
      head === "shorts" ||
      head === "live" ||
      head === "embed" ||
      head === "v" ||
      head === "e"
    ) {
      id = segs[1];
    }
  }

  if (!id || !YOUTUBE_ID.test(id)) return null;

  // Time can ride in the query (?t=90, &start=90) or the hash (#t=1m30s).
  const hash = new URLSearchParams(u.hash.replace(/^#/, ""));
  const start =
    parseStart(u.searchParams.get("t")) ??
    parseStart(u.searchParams.get("start")) ??
    parseStart(u.searchParams.get("time_continue")) ??
    parseStart(hash.get("t"));

  return start ? { provider: "youtube", id, start } : { provider: "youtube", id };
}

function parseTwitch(host: string, u: URL): ParsedVideo | null {
  const segs = segments(u);

  if (host === "clips.twitch.tv") {
    const slug = segs[0] === "embed" ? u.searchParams.get("clip") : segs[0];
    return slug && TWITCH_SLUG.test(slug) ? { provider: "twitch-clip", id: slug } : null;
  }

  if (host === "player.twitch.tv") {
    const video = u.searchParams.get("video")?.replace(/^v/i, "");
    if (video && TWITCH_VIDEO_ID.test(video)) return { provider: "twitch-video", id: video };
    const channel = u.searchParams.get("channel");
    if (channel && TWITCH_CHANNEL.test(channel)) {
      return { provider: "twitch-channel", channel: channel.toLowerCase() };
    }
    return null;
  }

  // twitch.tv/videos/123456
  if (segs[0] === "videos" && segs[1] && TWITCH_VIDEO_ID.test(segs[1])) {
    return { provider: "twitch-video", id: segs[1] };
  }
  // twitch.tv/<channel>/v/123456 and /<channel>/video/123456 (older share forms)
  if ((segs[1] === "v" || segs[1] === "video") && segs[2] && TWITCH_VIDEO_ID.test(segs[2])) {
    return { provider: "twitch-video", id: segs[2] };
  }
  // twitch.tv/<channel>/clip/Slug
  if (segs[1] === "clip" && segs[2] && TWITCH_SLUG.test(segs[2])) {
    return { provider: "twitch-clip", id: segs[2] };
  }
  // twitch.tv/<channel>
  const name = segs[0];
  if (
    name &&
    TWITCH_CHANNEL.test(name) &&
    !TWITCH_RESERVED.has(name.toLowerCase()) &&
    (segs.length === 1 || (segs.length === 2 && TWITCH_CHANNEL_TABS.has(segs[1].toLowerCase())))
  ) {
    return { provider: "twitch-channel", channel: name.toLowerCase() };
  }
  return null;
}

function parseVimeo(host: string, u: URL): ParsedVideo | null {
  const segs = segments(u);
  let id: string | undefined;
  let hash: string | undefined = u.searchParams.get("h") ?? undefined;

  if (host === "player.vimeo.com") {
    if (segs[0] === "video") id = segs[1];
  } else if (segs[0] && VIMEO_ID.test(segs[0])) {
    // vimeo.com/123456 or the unlisted form vimeo.com/123456/abcdef0123
    id = segs[0];
    if (segs[1]) hash = segs[1];
  } else if (segs[0] && VIMEO_PREFIXES.has(segs[0].toLowerCase())) {
    // vimeo.com/channels/staffpicks/123456, /groups/x/videos/123456, /showcase/1/video/123456
    id = segs[segs.length - 1];
  }

  if (!id || !VIMEO_ID.test(id)) return null;
  return hash && VIMEO_HASH.test(hash)
    ? { provider: "vimeo", id, hash }
    : { provider: "vimeo", id };
}

// TikTok's short share links (vm.tiktok.com/…, tiktok.com/t/…) hide the
// video's number behind a redirect that only TikTok can follow, so they
// stay plain links; the full address from the browser's address bar works.
function parseTikTok(u: URL): ParsedVideo | null {
  const segs = segments(u);
  let id: string | undefined;

  if (segs[0]?.startsWith("@") && segs[1] === "video") {
    // tiktok.com/@name/video/7301234567890123456
    id = segs[2];
  } else if (segs[0] === "v") {
    // m.tiktok.com/v/7301234567890123456.html (older mobile share form)
    id = segs[1]?.replace(/\.html?$/i, "");
  } else if (segs[0] === "player" && segs[1] === "v1") {
    id = segs[2];
  } else if (segs[0] === "embed") {
    // tiktok.com/embed/v2/7301234567890123456 and the older /embed/<id>
    id = /^v\d+$/.test(segs[1] ?? "") ? segs[2] : segs[1];
  }

  return id && TIKTOK_ID.test(id) ? { provider: "tiktok", id } : null;
}

/** Reads a pasted link. Never throws; unknown or malformed input becomes a `link`. */
export function parseVideoUrl(url: string): ParsedVideo {
  // An empty url marks "nothing safe to link to"; callers render nothing.
  if (typeof url !== "string") return { provider: "link", url: "" };
  const u = toHttpUrl(url);
  if (!u) return { provider: "link", url: "" };

  try {
    const host = u.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
    let parsed: ParsedVideo | null = null;

    if (
      host === "youtu.be" ||
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "gaming.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      parsed = parseYouTube(host, u);
    } else if (
      host === "twitch.tv" ||
      host === "m.twitch.tv" ||
      host === "go.twitch.tv" ||
      host === "clips.twitch.tv" ||
      host === "player.twitch.tv"
    ) {
      parsed = parseTwitch(host, u);
    } else if (host === "vimeo.com" || host === "player.vimeo.com") {
      parsed = parseVimeo(host, u);
    } else if (host === "tiktok.com" || host === "m.tiktok.com") {
      parsed = parseTikTok(u);
    }

    // u.href is the normalised http(s) address, safe to put in an href.
    return parsed ?? { provider: "link", url: u.href };
  } catch {
    return { provider: "link", url: u.href };
  }
}

/** Poster image for the click-to-play frame, when the provider offers one by URL. */
export function videoThumbnail(v: ParsedVideo): string | null {
  if (v.provider === "youtube" && YOUTUBE_ID.test(v.id)) {
    return `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
  }
  return null;
}

// Twitch only plays when `parent` is the bare hostname of the embedding
// page: no scheme, no port, no path.
function cleanHost(parentHost: string): string | null {
  if (typeof parentHost !== "string") return null;
  const host = parentHost
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "");
  return /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host) ? host : null;
}

/**
 * The iframe address for a parsed video, or null when it cannot be embedded
 * (plain links, or a Twitch video without a usable page hostname).
 * `parentHost` is the hostname of the page doing the embedding, normally
 * `window.location.hostname`; only Twitch uses it.
 */
export function videoEmbedSrc(v: ParsedVideo, parentHost: string): string | null {
  switch (v.provider) {
    case "youtube": {
      if (!YOUTUBE_ID.test(v.id)) return null;
      const start =
        typeof v.start === "number" && Number.isSafeInteger(v.start) && v.start > 0
          ? `&start=${v.start}`
          : "";
      return `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0${start}`;
    }
    case "twitch-video": {
      const host = cleanHost(parentHost);
      if (!host || !TWITCH_VIDEO_ID.test(v.id)) return null;
      return `https://player.twitch.tv/?video=${v.id}&parent=${host}&autoplay=true`;
    }
    case "twitch-clip": {
      const host = cleanHost(parentHost);
      if (!host || !TWITCH_SLUG.test(v.id)) return null;
      return `https://clips.twitch.tv/embed?clip=${v.id}&parent=${host}&autoplay=true`;
    }
    case "twitch-channel": {
      const host = cleanHost(parentHost);
      if (!host || !TWITCH_CHANNEL.test(v.channel)) return null;
      return `https://player.twitch.tv/?channel=${v.channel}&parent=${host}`;
    }
    case "vimeo": {
      if (!VIMEO_ID.test(v.id)) return null;
      const hash = v.hash && VIMEO_HASH.test(v.hash) ? `&h=${v.hash}` : "";
      return `https://player.vimeo.com/video/${v.id}?autoplay=1${hash}`;
    }
    case "tiktok": {
      if (!TIKTOK_ID.test(v.id)) return null;
      // TikTok's own Embed Player. rel=0 keeps the "more videos" screen to
      // the same account; the caption and sound credit stay switched off
      // because the page already shows the caption.
      return `https://www.tiktok.com/player/v1/${v.id}?autoplay=1&rel=0&music_info=0&description=0`;
    }
    default:
      return null;
  }
}
