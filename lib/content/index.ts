import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { marked } from "marked";
import type { z } from "zod";
import { fill } from "@/lib/text";
import { defaultLabels, defaultPageText, type Labels, type PageText } from "./defaults";
import {
  aboutSchema,
  characterSchema,
  commissionsSchema,
  galleryPageSchema,
  galleryPieceSchema,
  homeSchema,
  navSchema,
  patreonPageSchema,
  patreonPostsSchema,
  processPageSchema,
  processSchema,
  seriesSchema,
  siteSchema,
  themeSchema,
  tiktokSchema,
  updateSchema,
  updatesPageSchema,
  videoSchema,
  videosPageSchema,
  xPostsSchema,
  type Character,
  type GalleryPiece,
  type GallerySeries,
  type NavItem,
  type PatreonPost,
  type ProcessSeries,
  type Site,
  type Theme,
  type TikTokVideo,
  type Update,
  type Video,
  type XPost,
} from "./schema";

// =============================================================================
// The content loader. Everything the site shows is read from the files in
// /content by the functions below. This runs at build time only (it uses the
// file system), so import it from pages and server components, never from a
// "use client" file. Client components get what they need through props or
// through useSite() (components/SiteContext.tsx).
//
// Mistakes in a content file stop the build with a message that names the
// file and the field; the live site then simply stays on its last good
// version. A picture that doesn't exist is skipped with a warning instead.
// =============================================================================

const CONTENT = path.join(process.cwd(), "content");
const PUBLIC = path.join(process.cwd(), "public");

// In production builds each file is read once. In `npm run dev` nothing is
// cached, so an edit shows up on the next page load.
const cache = new Map<string, unknown>();
function once<T>(key: string, make: () => T): T {
  if (process.env.NODE_ENV !== "production") return make();
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

function problem(file: string, message: string): Error {
  return new Error(
    `\n\nThere is a problem in content/${file}\n  ${message}\n\nFix that file and save again. Until then the live site stays as it was.\n`
  );
}

function readText(file: string): string {
  const full = path.join(CONTENT, file);
  if (!fs.existsSync(full)) throw problem(file, "The file is missing.");
  return fs.readFileSync(full, "utf8");
}

function parseYaml(file: string, source: string): unknown {
  try {
    return YAML.parse(source) ?? {};
  } catch (err) {
    const e = err as { message?: string; linePos?: { line: number }[] };
    const line = e.linePos?.[0]?.line;
    throw problem(
      file,
      `The file isn't laid out correctly${line ? ` near line ${line}` : ""}. Check the indentation, and that text containing a colon is inside "quotes".\n  (${String(e.message ?? err).split("\n")[0]})`
    );
  }
}

function readYaml(file: string): Record<string, unknown> {
  const data = parseYaml(file, readText(file));
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw problem(file, 'The file should be a list of "name: value" lines.');
  }
  return data as Record<string, unknown>;
}

function check<S extends z.ZodTypeAny>(schema: S, data: unknown, file: string): z.infer<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => {
    const where = issue.path
      .map((p) => (typeof p === "number" ? `entry ${p + 1}` : `"${p}"`))
      .join(" → ");
    const message =
      issue.message === "Required" ? "is missing" : issue.message.replace(/^Expected/, "expected");
    return `${where || "The file"} ${message}`;
  });
  throw problem(file, lines.join("\n  "));
}

/** The entry files in a content folder. Files starting with _ or . are skipped (examples, notes). */
function entries(dir: string, ext: string): { file: string; slug: string }[] {
  const full = path.join(CONTENT, dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith(ext) && !f.startsWith("_") && !f.startsWith("."))
    .sort()
    .map((f) => ({ file: `${dir}/${f}`, slug: f.slice(0, -ext.length) }));
}

/** true when a site path like /art/gallery/x.webp exists in /public. */
export function publicFileExists(sitePath: string): boolean {
  if (!sitePath || /^https?:/i.test(sitePath)) return Boolean(sitePath);
  return fs.existsSync(path.join(PUBLIC, decodeURIComponent(sitePath.split("?")[0])));
}

const warned = new Set<string>();
function hasImage(file: string, sitePath: string): boolean {
  if (publicFileExists(sitePath)) return true;
  const note = `[content] content/${file}: the image ${sitePath} doesn't exist in /public, so it was skipped.`;
  if (!warned.has(note)) {
    warned.add(note);
    console.warn(note);
  }
  return false;
}

/** Lays the wording from a .yml file over the built-in wording. */
function mergeText<T>(base: T, over: unknown): T {
  if (typeof base === "string") {
    if (over === undefined) return base;
    if (over === null) return "" as T;
    return (typeof over === "object" ? base : String(over)) as T;
  }
  if (typeof base === "object" && base !== null) {
    const source = typeof over === "object" && over !== null ? (over as Record<string, unknown>) : {};
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(base)) out[key] = mergeText(value, source[key]);
    return out as T;
  }
  return base;
}

function pageText<K extends keyof PageText>(page: K): PageText[K] {
  return mergeText(defaultPageText[page], readYaml(`pages/${page}.yml`).text);
}

function byOrder<T extends { order: number }>(key: (item: T) => string) {
  return (a: T, b: T) => a.order - b.order || key(a).localeCompare(key(b));
}

function newestFirst<T extends { date: string }>(key: (item: T) => string) {
  return (a: T, b: T) => (a.date === b.date ? key(a).localeCompare(key(b)) : a.date < b.date ? 1 : -1);
}

// ---- site-wide ---------------------------------------------------------------

export function getSite(): Site {
  return once("site", () => check(siteSchema, readYaml("site.yml"), "site.yml"));
}

export function getTheme(): Theme {
  return once("theme", () => check(themeSchema, readYaml("theme.yml"), "theme.yml"));
}

export function getLabels(): Labels {
  return once("labels", () => mergeText(defaultLabels, readYaml("labels.yml")));
}

/** The menu: the entries from labels.yml, minus sections that have nothing in them yet. */
export function getNav(): NavItem[] {
  return once("nav", () => {
    const nav = check(navSchema, readYaml("labels.yml").nav, "labels.yml");
    const empty = {
      videos: getVideos().length === 0 && getTikTokVideos().length === 0,
      updates: getUpdates().length === 0 && getXPosts().length === 0,
      patreon: getPatreonPosts().length === 0,
    } as Record<string, boolean>;
    return nav
      .filter((item) => !empty[item.page])
      .map((item) => ({ label: item.label, href: `/${item.page}/` }));
  });
}

// ---- home ---------------------------------------------------------------------

export function getHome() {
  return once("home", () => {
    const file = "pages/home.yml";
    const data = check(homeSchema, readYaml(file), file);
    return {
      featured: data.featured.filter((f) => hasImage(file, f.image)),
      text: pageText("home"),
    };
  });
}

// ---- gallery and series -------------------------------------------------------

export function getGalleryPage() {
  return once("galleryPage", () => {
    const file = "pages/gallery.yml";
    return { ...check(galleryPageSchema, readYaml(file), file), text: pageText("gallery") };
  });
}

export function getSeries(): GallerySeries[] {
  return once("series", () => {
    const template = getGalleryPage().text.untitledSeries;
    return entries("series", ".yml")
      .map(({ file, slug }) => ({ ...check(seriesSchema, readYaml(file), file), id: slug }))
      .sort(byOrder((s) => s.id))
      .map((s, i) => ({
        ...s,
        label: s.title || fill(template, { n: String(i + 1).padStart(2, "0") }),
      }));
  });
}

export function getGallery(): GalleryPiece[] {
  return once("gallery", () => {
    const seriesIds = new Set(getSeries().map((s) => s.id));
    return entries("gallery", ".yml")
      .map(({ file, slug }) => {
        const piece = { ...check(galleryPieceSchema, readYaml(file), file), slug };
        if (piece.series && !seriesIds.has(piece.series)) {
          throw problem(
            file,
            `"series" says "${piece.series}", but there is no content/series/${piece.series}.yml. Use one of: ${[...seriesIds].join(", ") || "(no series yet)"}, or leave it empty.`
          );
        }
        return hasImage(file, piece.image) ? piece : null;
      })
      .filter((p): p is GalleryPiece => p !== null)
      .sort(newestFirst((p) => p.slug));
  });
}

// ---- process ------------------------------------------------------------------

export function getProcessPage() {
  return once("processPage", () => {
    const file = "pages/process.yml";
    return { ...check(processPageSchema, readYaml(file), file), text: pageText("process") };
  });
}

export function getProcess(): ProcessSeries[] {
  return once("process", () =>
    entries("process", ".yml")
      .map(({ file, slug }) => {
        const data = check(processSchema, readYaml(file), file);
        return { ...data, id: slug, stages: data.stages.filter((s) => hasImage(file, s.image)) };
      })
      .filter((s) => s.stages.length > 0)
      .sort(byOrder((s) => s.id))
  );
}

// ---- characters ---------------------------------------------------------------

export function getCharactersPage() {
  return once("charactersPage", () => ({ text: pageText("characters") }));
}

export function getCharacters(): Character[] {
  return once("characters", () =>
    entries("characters", ".yml")
      .map(({ file, slug }) => {
        const data = check(characterSchema, readYaml(file), file);
        const images = data.images.filter((img) => hasImage(file, img.image));
        return { ...data, slug, images, thumbnail: data.thumbnail || images[0]?.image || "" };
      })
      .sort(byOrder((c) => c.slug))
  );
}

// ---- commissions --------------------------------------------------------------

export function getCommissions() {
  return once("commissions", () => {
    const file = "pages/commissions.yml";
    const data = check(commissionsSchema, readYaml(file), file);
    return {
      ...data,
      pricingSheet: data.pricingSheet && hasImage(file, data.pricingSheet) ? data.pricingSheet : "",
      tiers: data.tiers.map((tier) => ({
        ...tier,
        examples: tier.examples.filter((e) => hasImage(file, e.image)),
      })),
      text: pageText("commissions"),
    };
  });
}

// ---- about --------------------------------------------------------------------

export function getAbout() {
  return once("about", () => {
    const file = "pages/about.yml";
    const data = check(aboutSchema, readYaml(file), file);
    return {
      ...data,
      /** The bio split into paragraphs (an empty line starts a new one). */
      paragraphs: data.bio.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      portrait: data.portrait && hasImage(file, data.portrait) ? data.portrait : "",
      text: pageText("about"),
    };
  });
}

// ---- videos -------------------------------------------------------------------

export function getVideosPage() {
  return once("videosPage", () => {
    const file = "pages/videos.yml";
    return { ...check(videosPageSchema, readYaml(file), file), text: pageText("videos") };
  });
}

export function getVideos(): Video[] {
  return once("videos", () =>
    entries("videos", ".yml")
      .map(({ file, slug }) => ({ ...check(videoSchema, readYaml(file), file), slug }))
      .sort(newestFirst((v) => v.slug))
  );
}

// ---- updates ------------------------------------------------------------------

export function getUpdatesPage() {
  return once("updatesPage", () => {
    const file = "pages/updates.yml";
    const data = check(updatesPageSchema, readYaml(file), file);
    return {
      ...data,
      /** Your X profile: the address in updates.yml, else the one the sync reported. */
      xUrl: data.xUrl || readSynced("x/posts.json", xPostsSchema, { profileUrl: "", posts: [] }).profileUrl,
      text: pageText("updates"),
    };
  });
}

/** Splits "---\nsettings\n---\nbody" into its two halves. */
function splitFrontmatter(file: string, source: string): { data: unknown; body: string } {
  const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/.exec(source);
  if (!match) {
    throw problem(
      file,
      'The file should start with a line of three dashes (---), then the "title:" and "date:" lines, then another line of three dashes, then the text of the update.'
    );
  }
  return { data: parseYaml(file, match[1]), body: match[2] ?? "" };
}

export function getUpdates(): Update[] {
  return once("updates", () =>
    entries("updates", ".md")
      .map(({ file, slug }) => {
        const { data, body } = splitFrontmatter(file, readText(file));
        const meta = check(updateSchema, data, file);
        return {
          ...meta,
          slug,
          image: meta.image && hasImage(file, meta.image) ? meta.image : "",
          html: marked.parse(body.trim(), { async: false, gfm: true, breaks: true }),
        };
      })
      .sort(newestFirst((u) => u.slug))
  );
}

// ---- patreon ------------------------------------------------------------------

export function getPatreonPage() {
  return once("patreonPage", () => {
    const file = "pages/patreon.yml";
    const data = check(patreonPageSchema, readYaml(file), file);
    let campaignUrl = "";
    try {
      campaignUrl = getPatreonData().campaignUrl;
    } catch {
      /* reported by getPatreonPosts */
    }
    return {
      ...data,
      /** Where the "visit" button goes: the address in patreon.yml, else the one Patreon reported. */
      patreonUrl: data.patreonUrl || campaignUrl,
      text: pageText("patreon"),
    };
  });
}

function getPatreonData() {
  return once("patreonData", () => {
    const file = "patreon/posts.json";
    if (!fs.existsSync(path.join(CONTENT, file))) return { campaignUrl: "", posts: [] };
    let raw: unknown;
    try {
      raw = JSON.parse(readText(file));
    } catch {
      throw problem(file, "This file is written by the Patreon sync and has been damaged. Delete it and run the sync again.");
    }
    return check(patreonPostsSchema, raw, file);
  });
}

/** Patreon posts, newest first, with hidden ones removed and the 18+ flag worked out. */
export function getPatreonPosts(): PatreonPost[] {
  return once("patreonPosts", () => {
    const file = "pages/patreon.yml";
    const settings = check(patreonPageSchema, readYaml(file), file);
    const clean = (url: string) => url.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
    const hidden = new Set(settings.hide.map(clean));
    const marker = settings.adultMarker.toLowerCase();
    // Pictures the owner attached by hand (pages/patreon.yml → pictures).
    const extra = new Map<string, string[]>();
    for (const entry of settings.pictures) {
      const key = clean(entry.post);
      extra.set(key, [...(extra.get(key) ?? []), ...entry.images.filter((img) => hasImage(file, img))]);
    }
    return getPatreonData()
      .posts.filter((post) => !hidden.has(clean(post.url)) && !hidden.has(post.id))
      .map((post) => ({
        ...post,
        // A locked post never shows pictures, even hand-attached ones.
        images: post.locked
          ? []
          : [
              ...(extra.get(clean(post.url)) ?? extra.get(post.id) ?? []),
              ...post.images.filter((img) => hasImage("patreon/posts.json", img)),
            ],
        excerpt: post.locked ? "" : post.excerpt,
        video: post.locked ? "" : post.video,
        nsfw:
          !post.locked &&
          (settings.allPostsAdult || (marker.length > 0 && post.title.toLowerCase().includes(marker))),
      }))
      .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0));
  });
}

// ---- tiktok and x (both written by the scheduled syncs in /scripts) ------------

/** Reads a file one of the sync scripts writes; a missing file just means "not set up yet". */
function readSynced<S extends z.ZodTypeAny>(file: string, schema: S, empty: z.infer<S>): z.infer<S> {
  return once(`synced:${file}`, () => {
    if (!fs.existsSync(path.join(CONTENT, file))) return empty;
    let raw: unknown;
    try {
      raw = JSON.parse(readText(file));
    } catch {
      throw problem(file, "This file is written by an automatic sync and has been damaged. Delete it and run the sync again.");
    }
    return check(schema, raw, file);
  });
}

const cleanLink = (url: string) => url.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();

/** Your newest TikToks, with hidden ones removed (settings in pages/videos.yml). */
export function getTikTokVideos(): TikTokVideo[] {
  return once("tiktok", () => {
    const file = "pages/videos.yml";
    const settings = check(videosPageSchema, readYaml(file), file);
    const hidden = new Set(settings.tiktokHide.map(cleanLink));
    return readSynced("tiktok/videos.json", tiktokSchema, { profileUrl: "", videos: [] })
      .videos.filter((v) => !hidden.has(cleanLink(v.url)) && !hidden.has(v.id))
      .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0))
      .slice(0, Math.max(0, Math.floor(settings.tiktokShown)))
      .map((v) => ({
        ...v,
        cover: v.cover && hasImage("tiktok/videos.json", v.cover) ? v.cover : "",
        nsfw: settings.tiktokAdult,
      }));
  });
}

/** The address of your TikTok profile: the one in videos.yml, else the one the sync reported. */
export function getTikTokProfileUrl(): string {
  return (
    getVideosPage().tiktokUrl ||
    readSynced("tiktok/videos.json", tiktokSchema, { profileUrl: "", videos: [] }).profileUrl
  );
}

/** Your newest X posts with pictures, hidden ones removed (settings in pages/updates.yml). */
export function getXPosts(): XPost[] {
  return once("xPosts", () => {
    const file = "pages/updates.yml";
    const settings = check(updatesPageSchema, readYaml(file), file);
    const hidden = new Set(settings.xHide.map(cleanLink));
    const marker = settings.xAdultMarker.toLowerCase();
    return readSynced("x/posts.json", xPostsSchema, { profileUrl: "", posts: [] })
      .posts.filter((p) => !hidden.has(cleanLink(p.url)) && !hidden.has(p.id))
      .map((p) => ({
        ...p,
        media: p.media.filter((m) => hasImage("x/posts.json", m.image)),
        // X's own "sensitive" flag always counts; the settings can add to it.
        nsfw:
          p.sensitive ||
          settings.xAllAdult ||
          (marker.length > 0 && p.text.toLowerCase().includes(marker)),
      }))
      .filter((p) => p.media.length > 0)
      .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0))
      .slice(0, Math.max(0, Math.floor(settings.xShown)));
  });
}

// ---- what client components may see ---------------------------------------------

/** The small, serialisable bundle handed to <SiteProvider> in app/layout.tsx. */
export function getSiteContext() {
  const site = getSite();
  return {
    site: {
      artistName: site.artistName,
      logoText: site.logoText,
      browserTitle: site.browserTitle,
      email: site.email,
      discordServer: site.discordServer,
      roles: site.roles,
    },
    theme: getTheme(),
    labels: getLabels(),
    nav: getNav(),
    commissionsOpen: getCommissions().commissionsOpen,
  };
}
export type SiteContextValue = ReturnType<typeof getSiteContext>;
