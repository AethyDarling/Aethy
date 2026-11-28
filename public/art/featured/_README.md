# Featured

This folder holds the small handful of pieces shown in the featured strip on the homepage — your absolute best work, the first art a visitor sees after the hero drawing.

## What goes here

- **3 to 6 pieces.** More than that dilutes the strip; the homepage isn't the gallery.
- These can be copies of files that also live in `gallery/` — that's fine and expected. Keeping a copy here makes it obvious which pieces are the showcase set.

## File naming

Lowercase, hyphens instead of spaces, e.g. `ascension-final.jpg`. Keep the names short and recognizable.

## Making a picture show up

The strip is the `featured:` list in `content/pages/home.yml`, in display order. Each entry gives the picture's full path, starting with `/art/`. The file `public/art/featured/ascension-final.jpg` is written:

```yaml
featured:
  - image: /art/featured/ascension-final.jpg
    nsfw: false
```

In Pages CMS (the browser editor) this is Pages > Home, "Selected work strip". The full guide is `content/README.md`.

## Format & size guidance

- **JPG** (quality ~85–90%) for painted work, **PNG** for crisp line art. **WebP** is fine too.
- **Dimensions:** 1600–2000 px on the longest side. These display large, so don't go below ~1200 px.
- **File size target:** under 600 KB each — the homepage should load fast.

## Adult content

Keep the featured strip all-ages — it's the first thing every visitor sees. An entry marked `nsfw: true` in `content/pages/home.yml` is never shown on the homepage, so an adult piece here must be marked that way like everywhere else.
