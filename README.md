# aethy.studio

Portfolio site for **Aethy**, freelance concept artist, anatomy first.

It is a static site: Next.js builds plain HTML files, and Cloudflare serves
them. There is no server and no database. Everything the site shows comes
from text files in `content/` and pictures in `public/art/`.

---

## Editing the site

**The editing guide is [`content/README.md`](content/README.md).** Start
there. It has an "I want to..." table for every common change.

The short version:

- Every piece of text, every setting and every list on the site lives in a
  file in `content/`. Pictures live in `public/art/`.
- You can edit those files in the browser with forms, using Pages CMS
  (<https://app.pagescms.org>), or by hand on GitHub. Both change the same
  files.
- After you save, the site rebuilds itself. The change is live in a couple
  of minutes.
- Adult work is hidden behind an 18+ confirmation only if its entry says
  `nsfw: true`. That is the one thing to remember.
- A mistake in a file never breaks the live site. The rebuild stops with a
  message naming the file, and the site stays as it was until the file is
  fixed.

---

## Folder map

| Path | What it is |
|---|---|
| `content/` | **Everything you edit.** Guide: `content/README.md` |
| `content/site.yml`, `theme.yml`, `labels.yml` | Site details, colours, menu and shared wording |
| `content/pages/` | One file per page: its settings and all its wording |
| `content/gallery/`, `series/`, `characters/`, `process/`, `videos/` | One small `.yml` file per item. `_example.yml` in each is a template |
| `content/updates/` | One `.md` file per update |
| `content/patreon/posts.json` | Written by the Patreon sync. Not edited by hand |
| `public/art/` | The pictures. Each folder has a `_README.md` with sizes and formats |
| `.pages.yml` | The form layout for Pages CMS. It adds nothing to the site |
| `docs/patreon-setup.md` | How to connect your Patreon page (one-time setup) |
| `app/`, `components/`, `lib/` | The site's code |
| `scripts/patreon-sync.mjs`, `.github/workflows/patreon-sync.yml` | The automatic Patreon sync |
| `wrangler.jsonc`, `next.config.mjs` | Build and hosting settings |

---

## Deployment

The site is hosted on Cloudflare and deploys from this repository. Every
push to `main` rebuilds and publishes it. A save in Pages CMS or in
GitHub's editor is a push to `main`.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `npm run build` |
| Output folder | `out` |

What is in the repository:

- `npm run build` runs `next build`. Because `next.config.mjs` sets
  `output: 'export'`, that writes the finished site into `out/`.
- `wrangler.jsonc` describes the Cloudflare side: a Worker named `aethy`
  that only serves static files from `./out`. `npx wrangler deploy` runs
  the build first (`npx next build`), then uploads the folder. An address
  that does not exist gets the site's own 404 page. No server code runs.
- The build needs no environment variables or secrets. (The Patreon sync
  uses secrets, but it runs on GitHub, not in the build. See
  `docs/patreon-setup.md`.)

---

## For developers

```bash
npm install        # once
npm run dev        # local dev server at localhost:3000
npm run build      # static export into out/
npm run start      # serve the built out/ folder locally
npm run typecheck
```

**Where content comes from**

- All content is read from `/content` by `lib/content/index.ts`, at build
  time only (it uses `node:fs`). Pages and server components import from
  `@/lib/content`: `getSite()`, `getGallery()`, `getCommissions()` and so
  on.
- `lib/content/schema.ts` holds the zod schema of every content file.
  A file that does not fit stops the build with a plain-language message
  naming the file and the field. A missing picture is skipped with a
  warning instead.
- `lib/content/defaults.ts` holds the built-in wording. The `text:` block
  of `content/pages/<page>.yml` and `content/labels.yml` are laid over it,
  so a missing line falls back to the default and can never blank the page.
- Client components (`"use client"`) must never import `@/lib/content`,
  except with `import type`. They get data through props from the page, or
  site-wide values from `useSite()` in `components/SiteContext.tsx`
  (`site`, `theme`, `labels`, `nav`, `commissionsOpen`).
- `fill()` in `lib/text.ts` fills `{placeholders}` in wording.
- File names starting with `_` or `.` in a content folder are ignored by
  the loader. That is how the `_example` templates stay off the site.

**Adding an editable line**

1. Add it to the schema (`lib/content/schema.ts`), or for wording to
   `lib/content/defaults.ts`.
2. Add it to the matching `.yml` file, with a one-line `#` note above it in
   plain language.
3. Add a field for it in `.pages.yml`, so it shows up in Pages CMS. The
   notes at the top of that file list the things that are easy to get wrong.

Visitor-facing wording belongs in the content files, never hard-coded in
a component.

**Rules to keep**

- Static export only (`output: 'export'` in `next.config.mjs`). No server
  code, no API routes. Anything dynamic happens in the browser.
- Design rules: **no gradients, no glows, no generated imagery.** Flat
  colour, hairlines, typography, and the artist's own files. If a visual is
  missing, render a labelled `.art-slot` instead.
- Adult work (`nsfw: true`) is not rendered at all until the visitor
  confirms 18+. It is also left out of the homepage strip and the sitemap.
- The hero looks at what is in `public/art/hero/` at build time
  (`components/hero/Hero.tsx`) and picks the SVG draw-on, the staged PNG
  reveal, a single finished image, or the labelled slot.
- Reduced motion is honoured everywhere (`useReducedMotion` plus a global
  CSS clamp). The hero then shows its finished composition without
  animating.
