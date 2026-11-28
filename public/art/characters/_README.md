# Characters

This folder holds one subfolder per character. Each character's folder contains their reference sheets and supporting art.

## The pattern

```
characters/
  example-character/     ← rename/copy this pattern for each character
    ref-sheet.png
    portrait.jpg
    expressions.jpg
    ...
```

- **Folder name:** the character's name, lowercase, hyphens instead of spaces (e.g. `vex`, `sister-maru`).
- Put everything for that character inside their folder: main reference sheet, close-ups, outfit variants, expression sheets, older art you still want shown.

Look inside `example-character/` for a walkthrough of suggested filenames and formats — then create a real folder per character following the same shape. (You can delete `example-character/` once you have real ones.)

## Making a character show up

Every character needs their own file in `content/characters/` (name, description, which pictures to show, `nsfw`) or they won't appear on the site:

1. Copy `content/characters/_example.yml` and rename the copy after the character (e.g. `sister-maru.yml`). That name becomes the web address `/characters/sister-maru/`. Using the same name as the picture folder keeps things easy to find.
2. In it, write each picture's full path, starting with `/art/`. The file `public/art/characters/sister-maru/ref-sheet.png` is written `/art/characters/sister-maru/ref-sheet.png`.

In Pages CMS (the browser editor) this is Artwork > Characters. The full guide is `content/README.md`.
