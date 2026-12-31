import { z } from "zod";

// The shape of every editable file in /content. The loader (./index.ts)
// checks each file against these and turns mistakes into plain-language
// build errors that name the file and the field.
//
// Client components may import the TYPES from here (`import type`), never
// the schemas themselves.

/** Text that may be left out or blank. */
const text = z
  .union([z.string(), z.number(), z.boolean(), z.null()])
  .optional()
  .transform((v) => (v === null || v === undefined ? "" : String(v).trim()));

/** Text that must be filled in. */
const requiredText = text.refine((v) => v.length > 0, { message: "is empty; it needs some text" });

/** true / false. Accepts "true"/"yes" style text too, so a stray quote doesn't break the build. */
const flag = z
  .union([z.boolean(), z.string(), z.null()])
  .optional()
  .transform((v) => (typeof v === "string" ? /^(true|yes|on)$/i.test(v.trim()) : Boolean(v)));

/** A list that may be left out, empty, or written as null. */
function list<T extends z.ZodTypeAny>(item: T) {
  return z
    .union([z.array(item), z.null()])
    .optional()
    .transform((v) => v ?? []);
}

/**
 * A picture: a path starting with /art/ (the file lives in public/art/).
 * A leading slash is added if it's missing.
 */
const image = text.transform((v) => (v && !v.startsWith("/") && !/^https?:/i.test(v) ? `/${v}` : v));
const requiredImage = image.refine((v) => v.length > 0, { message: "is empty; it needs an image path like /art/gallery/my-piece.webp" });

/** A date written as 2026-08 or 2026-08-15. */
const date = z
  .union([z.string(), z.number(), z.date()])
  .transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()))
  .refine((v) => /^\d{4}-\d{2}(-\d{2})?([T ].*)?$/.test(v), {
    message: 'should be a date like 2026-08 or 2026-08-15',
  })
  .transform((v) => v.slice(0, 10));

const order = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v) => {
    const n = Number(v);
    return v === null || v === undefined || v === "" || Number.isNaN(n) ? 1000 : n;
  });

const hex = requiredText.refine((v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v), {
  message: 'should be a hex colour in quotes, like "#d0a24a"',
});
const amount = z.coerce.number({ invalid_type_error: "should be a number" });

// ---- site.yml ---------------------------------------------------------------

export const siteSchema = z.object({
  artistName: requiredText,
  logoText: requiredText,
  browserTitle: requiredText,
  siteName: requiredText,
  tagline: text,
  roles: list(requiredText),
  email: requiredText,
  discordName: text,
  discordServer: text.refine((v) => v === "" || /^https?:\/\//.test(v), { message: "should start with https://" }),
  siteUrl: requiredText.refine((v) => /^https?:\/\//.test(v), { message: "should start with https://" }),
  shareImage: image,
  credits: list(requiredText),
  socials: list(z.object({ label: requiredText, url: requiredText })),
});
export type Site = z.infer<typeof siteSchema>;

// ---- theme.yml --------------------------------------------------------------

export const themeSchema = z.object({
  colors: z.object({
    ink: hex,
    surface: hex,
    line: hex,
    bone: hex,
    muted: hex,
    amber: hex,
    mint: hex,
    rust: hex,
  }),
  hero: z.object({
    strokeColor: hex,
    recolorStrokes: flag,
    drawDurationMs: amount,
    textDelayMs: amount,
    textStaggerMs: amount,
    parallaxPx: amount,
    particleCount: amount,
    particleSpeed: amount,
    ambientDriftPx: amount,
  }),
});
export type Theme = z.infer<typeof themeSchema>;

// ---- labels.yml -------------------------------------------------------------

export const NAV_PAGES = [
  "gallery",
  "process",
  "characters",
  "videos",
  "updates",
  "patreon",
  "commissions",
  "about",
] as const;
export type NavPage = (typeof NAV_PAGES)[number];

export const navSchema = list(
  z.object({
    label: requiredText,
    page: z.enum(NAV_PAGES, {
      errorMap: () => ({ message: `should be one of: ${NAV_PAGES.join(", ")}` }),
    }),
  })
);
export type NavItem = { label: string; href: string };

// ---- gallery/*.yml, series/*.yml -------------------------------------------

export const galleryPieceSchema = z.object({
  image: requiredImage,
  title: text,
  description: text,
  date,
  tags: list(requiredText.transform((t) => t.toLowerCase())),
  nsfw: flag,
  credit: text,
  series: text,
});
export type GalleryPiece = z.infer<typeof galleryPieceSchema> & {
  /** The file's name without .yml; unique per piece. */
  slug: string;
};

export const seriesSchema = z.object({
  order,
  title: text,
  intro: text,
});
export type GallerySeries = z.infer<typeof seriesSchema> & {
  /** The file's name without .yml; used in the web address /series/<id>/ . */
  id: string;
  /** The title, or "Series 01" style when it has none. */
  label: string;
};

// ---- characters/*.yml -------------------------------------------------------

export const characterSchema = z.object({
  order,
  name: requiredText,
  species: text,
  description: text,
  thumbnail: image,
  nsfw: flag,
  images: list(z.object({ image: requiredImage, label: text, nsfw: flag })),
});
export type Character = z.infer<typeof characterSchema> & {
  /** The file's name without .yml; used in the web address /characters/<slug>/ . */
  slug: string;
};
export type CharacterImage = Character["images"][number];

// ---- process/*.yml ----------------------------------------------------------

export const processSchema = z.object({
  order,
  title: requiredText,
  intro: text,
  nsfw: flag,
  stages: list(z.object({ image: requiredImage, name: requiredText, caption: text })),
});
export type ProcessSeries = z.infer<typeof processSchema> & { id: string };

// ---- pages/home.yml ---------------------------------------------------------

export const homeSchema = z.object({
  featured: list(z.object({ image: requiredImage, title: text, nsfw: flag })),
});

// ---- pages/gallery.yml, pages/process.yml -----------------------------------

export const galleryPageSchema = z.object({
  firstTag: text.transform((t) => t.toLowerCase()),
  lastTag: text.transform((t) => t.toLowerCase()),
});

export const processPageSchema = z.object({
  autoplayMs: amount.default(1400),
});

// ---- pages/commissions.yml --------------------------------------------------

export const commissionsSchema = z.object({
  commissionsOpen: flag,
  howToOrder: text,
  pricingSheet: image,
  tiers: list(
    z.object({
      name: requiredText,
      description: text,
      priceFrom: z
        .union([z.number(), z.string(), z.null()])
        .optional()
        .transform((v) => (v === null || v === undefined || v === "" ? null : Number(v)))
        .refine((v) => v === null || !Number.isNaN(v), { message: "should be a number, like 120" }),
      currency: text,
      priceNote: text,
      examples: list(z.object({ image: requiredImage, nsfw: flag })),
    })
  ),
  willDraw: list(requiredText),
  wontDraw: list(requiredText),
  terms: list(requiredText),
});
export type Commissions = z.infer<typeof commissionsSchema>;
export type CommissionTier = Commissions["tiers"][number];
export type CommissionExample = CommissionTier["examples"][number];

// ---- pages/about.yml --------------------------------------------------------

export const aboutSchema = z.object({
  bio: text,
  portrait: image,
  portraitAlt: text,
  whatIDo: list(z.object({ title: requiredText, text: text })),
});

// ---- videos/*.yml, pages/videos.yml -----------------------------------------

export const videoSchema = z.object({
  title: requiredText,
  url: requiredText.refine((v) => /^https?:\/\//i.test(v), {
    message: "should be a full link starting with https://",
  }),
  kind: text
    .transform((v) => v.toLowerCase())
    .transform((v) => (v === "stream" || v === "vod" ? "stream" : "video")),
  date,
  description: text,
  nsfw: flag,
});
export type Video = z.infer<typeof videoSchema> & { slug: string };

export const videosPageSchema = z.object({
  youtubeUrl: text,
  twitchUrl: text,
  tiktokUrl: text,
  tiktokShown: amount.default(12),
  tiktokAdult: flag,
  tiktokHide: list(requiredText),
});

// ---- tiktok/videos.json (written by scripts/tiktok-sync.mjs) -----------------

const optionalNumber = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v) => {
    const n = Number(v);
    return v === null || v === undefined || v === "" || Number.isNaN(n) ? 0 : n;
  });

export const tiktokSchema = z.object({
  profileUrl: text,
  videos: list(
    z.object({
      id: z.union([z.string(), z.number()]).transform(String),
      url: requiredText,
      caption: text,
      publishedAt: requiredText,
      cover: text,
      width: optionalNumber,
      height: optionalNumber,
      duration: optionalNumber,
    })
  ),
});
export type TikTokVideo = z.infer<typeof tiktokSchema>["videos"][number] & {
  /** true when the video should sit behind the 18+ gate. */
  nsfw: boolean;
};

// ---- x/posts.json (written by scripts/x-sync.mjs), pages/updates.yml ---------

export const updatesPageSchema = z.object({
  xUrl: text,
  xShown: amount.default(12),
  xAdultMarker: text,
  xAllAdult: flag,
  xHide: list(requiredText),
});

export const xPostsSchema = z.object({
  profileUrl: text,
  posts: list(
    z.object({
      id: z.union([z.string(), z.number()]).transform(String),
      url: requiredText,
      text: text,
      publishedAt: requiredText,
      sensitive: flag,
      media: list(
        z.object({
          type: text.transform((v) => (v === "video" || v === "animated_gif" ? v : "photo")),
          image: requiredText,
          width: optionalNumber,
          height: optionalNumber,
          alt: text,
        })
      ),
    })
  ),
});
export type XPost = z.infer<typeof xPostsSchema>["posts"][number] & {
  /** true when the post should sit behind the 18+ gate. */
  nsfw: boolean;
};

// ---- updates/*.md -----------------------------------------------------------

export const updateSchema = z.object({
  title: requiredText,
  date,
  image: image,
  imageAlt: text,
  video: text,
  nsfw: flag,
});
export type Update = z.infer<typeof updateSchema> & {
  slug: string;
  /** The body of the post, already turned from Markdown into HTML. */
  html: string;
};

// ---- pages/patreon.yml, patreon/posts.json ----------------------------------

export const patreonPageSchema = z.object({
  patreonUrl: text,
  adultMarker: text,
  allPostsAdult: flag,
  hide: list(requiredText),
  pictures: list(z.object({ post: requiredText, images: list(requiredImage) })),
});

export const patreonPostsSchema = z.object({
  campaignUrl: text,
  posts: list(
    z.object({
      id: z.union([z.string(), z.number()]).transform(String),
      title: text,
      url: requiredText,
      publishedAt: requiredText,
      locked: flag,
      excerpt: text,
      images: list(requiredText),
      video: text,
    })
  ),
});
export type PatreonPost = z.infer<typeof patreonPostsSchema>["posts"][number] & {
  /** true when the post should sit behind the 18+ gate. */
  nsfw: boolean;
};
