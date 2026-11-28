# Gallery

This folder holds every finished work and study that appears in the main gallery page of the site.

## What goes here

- Finished illustrations
- Anatomy studies, figure studies, sketchbook pages you're happy to show
- Anything you want browsable in the main gallery grid

## File naming

Use short, lowercase names with hyphens instead of spaces, e.g.:

- `torso-study-03.jpg`
- `winged-figure-final.png`

## Making a picture show up

A picture in this folder does nothing by itself. Each piece needs its own small file in `content/gallery/` that points at it:

1. Copy `content/gallery/_example.yml` and rename the copy (e.g. `torso-study-03.yml`).
2. On its `image:` line, write the picture's full path, starting with `/art/`. The file `public/art/gallery/torso-study-03.jpg` is written:

   ```yaml
   image: /art/gallery/torso-study-03.jpg
   ```

3. Fill in the description, date, tags and `nsfw`, and save.

The spelling must match the real file exactly, including capital letters and the ending (`.jpg` / `.png` / `.webp`). If it doesn't match, the piece is simply left out until it does.

If you use Pages CMS (the browser editor), you can skip all of this: adding a gallery piece there uploads the picture into this folder and writes the path for you. The full guide is `content/README.md`.

## Format & size guidance

- **JPG** for full-color painted work (quality ~80–90%). Best size-to-quality for paintings.
- **PNG** only when you need transparency or the piece is crisp line art (JPG smears clean lines).
- **WebP** is fine too.
- **Dimensions:** 1600–2400 px on the longest side. Bigger than 2400 px just slows the page down; smaller than ~1200 px looks soft on large screens.
- **File size target:** under 800 KB per image, ideally 300–500 KB. If a JPG export comes out larger, lower the quality slider a notch.
- Don't upload print-resolution originals here — keep those safe elsewhere.

## Adult content

Adult pieces can live in this folder like any other file — but you MUST set `nsfw: true` in that piece's file in `content/gallery/` so the site hides it until the visitor confirms they are 18+. Nothing else hides it.
