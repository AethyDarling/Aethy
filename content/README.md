# How to edit this site

Everything the site shows comes from the files in this `content` folder and
the pictures in `public/art`. You never need to touch any code.

There are two ways to edit. Both change the same files, so use whichever you
like, and switch whenever you want.

- **In the browser, with forms.** Pages CMS shows each file as a form with
  boxes and switches. See [Editing in the browser](#editing-in-the-browser-with-pages-cms).
- **By hand.** Open a file on GitHub, press the pencil, change it, press
  "Commit changes". See [Editing by hand](#editing-by-hand-the-rules).

Either way, the site rebuilds itself after you save. Your change is live in a
couple of minutes.

---

## I want to...

| I want to... | Open this file | In Pages CMS |
|---|---|---|
| **Open or close commissions** | `content/pages/commissions.yml`, the line `commissionsOpen:` (`true` = open, `false` = closed) | Pages > Commissions, the first switch |
| Change tiers, prices or terms | `content/pages/commissions.yml` | Pages > Commissions |
| **Add a gallery piece** | Put the picture in `public/art/gallery/`. Copy `content/gallery/_example.yml`, rename the copy, fill it in | Artwork > Gallery pieces, add a new entry |
| Remove a gallery piece | Delete its file in `content/gallery/` | Artwork > Gallery pieces, delete the entry |
| **Mark something as 18+** | The line `nsfw: true` in that thing's file | The "18+ (adult)" switch |
| Group pieces into a series | Copy `content/series/_example.yml`. Then set `series:` in each piece | Artwork > Series |
| **Add a character** | Put the pictures in `public/art/characters/their-name/`. Copy `content/characters/_example.yml` | Artwork > Characters, add a new entry |
| Add a step-by-step breakdown | Copy `content/process/_example.yml` | Artwork > Process breakdowns, add a new entry |
| **Post an update** | Copy `content/updates/_example.md` | Posts > Updates, add a new entry |
| **Add a video or a stream** | Copy `content/videos/_example.yml` and paste the link (YouTube, Twitch, TikTok or Vimeo) | Posts > Videos and streams, add a new entry |
| Choose the pieces on the homepage | `content/pages/home.yml`, the list `featured:` | Pages > Home |
| Change the big homepage drawing | Replace the file in `public/art/hero/` (see the `_README.md` there) | Not in Pages CMS |
| **Change the colours** | `content/theme.yml` | Site settings > Colours and hero animation |
| **Change the menu** | `content/labels.yml`, the list `nav:` | Site settings > Menu and shared wording |
| **Change wording on a page** | `content/pages/` + the page's name, the block `text:` | Pages > the page > "Wording on this page" |
| Change the footer, the 18+ notice or the "page not found" page | `content/labels.yml` | Site settings > Menu and shared wording |
| Change your name, email, links or credits | `content/site.yml` | Site settings > Site details |
| Change your Discord username or server invite | `content/site.yml`, the lines `discordName:` and `discordServer:`, and the server's entry under `socials:` | Site settings > Site details |
| Change your bio | `content/pages/about.yml` | Pages > About |
| Change the picture shown in link previews | `content/site.yml`, the line `shareImage:` | Site settings > Site details |
| **Hide a Patreon post** | `content/pages/patreon.yml`, the list `hide:` (paste the post's link) | Pages > Patreon |
| Add a picture to a Patreon post | Put the picture in `public/art/patreon/`. Then `content/pages/patreon.yml`, the list `pictures:` | Pages > Patreon |
| **Hide a TikTok** | `content/pages/videos.yml`, the list `tiktokHide:` (paste the video's link) | Pages > Videos |
| **Hide an X post** | `content/pages/updates.yml`, the list `xHide:` (paste the post's link) | Pages > Updates |
| Change how many TikToks are shown | `content/pages/videos.yml`, the line `tiktokShown:` (`0` hides the section) | Pages > Videos |
| Change how many X posts are shown | `content/pages/updates.yml`, the line `xShown:` (`0` hides the section) | Pages > Updates |
| Mark all TikToks as 18+ | `content/pages/videos.yml`, the line `tiktokAdult: true` | Pages > Videos |
| Mark all X posts as 18+ | `content/pages/updates.yml`, the line `xAllAdult: true` | Pages > Updates |
| Mark all Patreon posts as 18+ | `content/pages/patreon.yml`, the line `allPostsAdult: true` | Pages > Patreon |
| Change your YouTube, Twitch or TikTok link | `content/pages/videos.yml` | Pages > Videos |
| Change your X profile link | `content/pages/updates.yml`, the line `xUrl:` | Pages > Updates |
| Set up automatic Patreon posts | Follow `docs/patreon-setup.md` (once) | Not in Pages CMS |
| Set up automatic TikToks | Follow `docs/tiktok-setup.md` (once) | Not in Pages CMS |
| Set up automatic X posts | Follow `docs/x-setup.md` (once) | Not in Pages CMS |

Files whose name starts with `_` (like `_example.yml`) are templates. The
site ignores them. Copy them, never edit them in place.

---

## The one rule you must remember: 18+

The site is safe for work by default.

- `nsfw: true` hides a thing until the visitor confirms they are 18 or older.
- `nsfw: false` shows it to everyone.

That line is the **only** thing that hides adult work. The site cannot tell
by itself. Gallery pieces, characters, single character pictures, process
breakdowns, commission examples, updates and videos all have it.

Two places must always stay safe for work: the homepage strip (`featured:`)
and the link preview picture (`shareImage:`).

Posts brought over automatically (Patreon, TikTok, X) have no file of their
own, so they have no `nsfw` line. Their 18+ settings sit in the page's file
instead:

- **Patreon:** `content/pages/patreon.yml`. `adultMarker:` hides any post
  whose title contains that text. `allPostsAdult: true` hides them all.
- **TikTok:** `content/pages/videos.yml`. `tiktokAdult: true` hides them all.
- **X:** `content/pages/updates.yml`. Posts that X itself marks as sensitive
  are always hidden. `xAdultMarker:` also hides any post whose text contains
  that text. `xAllAdult: true` hides them all.

"Hidden" always means: until the visitor confirms they are 18 or older.

---

## What is in this folder

| File or folder | What it holds |
|---|---|
| `site.yml` | Your name, email, links, credits, link preview picture |
| `theme.yml` | Colours and the homepage hero animation |
| `labels.yml` | The menu, and wording shared by every page (footer, 18+ notice, "page not found") |
| `pages/` | One file per page: its settings, and a `text:` block with all its wording |
| `gallery/` | One small file per gallery piece |
| `series/` | One file per series |
| `characters/` | One file per character |
| `process/` | One file per step-by-step breakdown |
| `videos/` | One file per video or stream |
| `updates/` | One file per update |
| `patreon/`, `tiktok/`, `x/` | Written automatically from your Patreon, TikTok and X. **Do not edit them.** They get overwritten |

For series and characters, the file's name is the web address.
`characters/sister-maru.yml` becomes `/characters/sister-maru/`.

---

## Things that update by themselves

Three parts of the site can fill themselves in. Once one is set up, the site
checks for new posts every 30 minutes and adds them. You do nothing.

| What | Where it shows | Setup guide |
|---|---|---|
| Your **Patreon** posts | The Patreon page | `docs/patreon-setup.md` |
| Your **TikToks** | The Videos page, in their own section | `docs/tiktok-setup.md` |
| Your **X (Twitter)** posts with pictures | The Updates page, under your own updates | `docs/x-setup.md` |

- **Each one is set up once**, by following its guide. Until then that part
  of the site simply stays empty or hidden.
- **X charges for this.** Reading your posts through X costs a small
  pay-per-use fee. The guide has the details.
- **TikTok needs approval.** You have to register a "developer app" with
  TikTok, and TikTok decides whether to approve it. That is not guaranteed.
  The guide has the details. Until then you can still add single TikToks by
  hand, as videos (see the table above).
- **Never edit what they write.** The posts are saved in `content/patreon/`,
  `content/tiktok/` and `content/x/`, and their pictures in
  `public/patreon/`, `public/tiktok/` and `public/x/`. Those six folders are
  rewritten automatically. Anything you change there is lost.
- **You still decide what shows.** To hide a post, limit how many are shown,
  or mark them 18+, use the page's own file: `content/pages/patreon.yml`,
  `content/pages/videos.yml` or `content/pages/updates.yml`.

---

## Editing by hand: the rules

The `.yml` files are plain text. Each line is a name, a colon, a space, and
a value:

```yaml
artistName: Aethy
```

There are six rules. The files repeat them in their notes.

**1. Lines starting with `#` are notes.** The site ignores them. They are
there to help you.

**2. Keep the indentation.** The spaces at the start of a line matter. Use
spaces, never the Tab key. Lines that belong together start in the same
column:

```yaml
colors:
  ink: "#0a0a0b"
  bone: "#f2f2f0"
```

**3. Put text in "quotes" if it contains a colon ( : ) or a hash ( # ).**
Colour codes always need quotes, because they start with `#`. When unsure,
add quotes. They never hurt.

```yaml
description: "Night market study: lantern light on wet stone."
amber: "#d0a24a"
```

**4. `true` and `false` have no quotes.**

```yaml
nsfw: false
commissionsOpen: true
```

**5. A list is one item per line, each starting with a hyphen and a space.**
An empty list is written `[]`.

```yaml
tags:
  - anatomy
  - sketchbook

terms: []
```

Some lists hold small groups of lines. Each group starts at the hyphen.
To add one, copy a whole group and keep the same indentation:

```yaml
socials:
  - label: Twitter/X
    url: https://x.com/yourname
  - label: YouTube
    url: https://www.youtube.com/yourchannel
```

**6. For several paragraphs, use `|`.** Write the text underneath, indented
by two spaces. Leave an empty line between paragraphs.

```yaml
bio: |
  First paragraph.

  Second paragraph.
```

### Other things worth knowing

- **Empty means hidden.** To leave something out, write `""` (two quotes)
  or `[]` for a list. The section it belongs to disappears from the page.
- **Words in curly brackets get filled in.** In wording such as
  `Artwork by {artist}`, the site swaps `{artist}` for your name. Keep the
  brackets and the word inside them exactly as they are.
- **Dates.** Gallery pieces use year-month: `2026-08`. Updates and videos
  use year-month-day: `2026-08-15`.
- **File names.** Lowercase letters, numbers and hyphens. No spaces. For
  example `night-market.yml`.
- **Pictures are written as a path starting with `/art/`.** The file
  `public/art/gallery/night-market.webp` is written
  `/art/gallery/night-market.webp`.
- **Updates end in `.md`, not `.yml`.** The settings sit between two lines of
  three dashes. Your text goes underneath. `_example.md` shows how.

---

## Pictures: where they go and how big

Pictures live in `public/art/`. Each folder there has a `_README.md` with
the details.

| Folder | What goes in it | Size (longest side) | Keep under |
|---|---|---|---|
| `public/art/gallery/` | Every piece in the gallery | 1600-2400 px | 800 KB (300-500 KB is ideal) |
| `public/art/featured/` | The 3 to 6 pieces on the homepage | 1600-2000 px | 600 KB |
| `public/art/characters/<name>/` | One folder per character | Reference sheets up to 2400 px. Portraits 800-1200 px | 800 KB |
| `public/art/commissions/` | Pricing sheet and example pieces | Examples 1200-1600 px. Pricing sheet up to 2000 px wide | 800 KB |
| `public/art/patreon/` | Pictures you add to a Patreon post by hand | About 1600 px | 800 KB |
| `public/art/hero/` | The big homepage drawing | See the `_README.md` in that folder | |

Pictures for updates and process breakdowns can go in any folder under
`public/art/`. A folder of their own keeps things tidy, for example
`public/art/updates/`.

- **Format.** JPG for painted work (quality about 85%). PNG for line art,
  for anything with small text, and when you need a see-through background.
  WebP is fine too. The pictures already on the site are WebP.
- **Never upload print-size originals.** Export a web copy and keep the
  original somewhere safe. Big files make the site slow.
- **Name files in lowercase with hyphens.** `winged-figure-final.png`, not
  `Winged Figure FINAL.png`.
- **A picture does nothing by itself.** It only appears once a content file
  points at it.

To upload by hand: open the folder on GitHub, press "Add file", then
"Upload files".

---

## If you make a mistake

Nothing breaks. The site checks every file before it updates.

- If a file has a mistake, **the update stops and the live site stays
  exactly as it was.** Visitors never see a broken page.
- The update's log names the problem in plain words. It looks like this:

  ```
  There is a problem in content/gallery/night-market.yml
    "date" should be a date like 2026-08 or 2026-08-15

  Fix that file and save again. Until then the live site stays as it was.
  ```

  You find that log in your Cloudflare dashboard, on the failed build.
- **Fix the file and save again.** The site then updates as normal.

The usual causes:

- Text with a colon or a hash that is not in quotes.
- A line that lost its indentation, or was indented with Tab.
- A colour code without quotes.
- A `series:` name that does not match any file in `content/series/`.

A picture that does not exist is different. The site still updates. That one
picture is simply left out until the file is there. Check the spelling of
the path, including capital letters and the ending (`.webp`, `.png`,
`.jpg`).

Every change is kept in the history on GitHub, so anything can be undone.

---

## Editing in the browser with Pages CMS

Pages CMS is a website that shows these same files as forms. It signs in
with your GitHub account and saves straight into this repository. It adds
nothing to your site.

### First time

1. Go to <https://app.pagescms.org>.
2. Sign in with GitHub.
3. Install the Pages CMS app on the GitHub account that owns this
   repository. GitHub asks which repositories the app may use. Choose
   "Only select repositories" and pick this one.
4. Back in Pages CMS, open this repository. If it asks for a branch, choose
   `main`.

### Every time after that

1. Go to <https://app.pagescms.org> and open the repository.
2. Pick what you want to edit in the side menu. It is grouped as
   **Artwork**, **Posts**, **Pages** and **Site settings**.
3. Change the boxes. The small text under a box explains it.
4. Save. The site rebuilds, and your change is live in a couple of minutes.

### Good to know

- **Saving in Pages CMS removes the `#` notes from that file.** It rewrites
  the file in its own tidy way. Nothing is lost on the site. The hints under
  each box say the same things, and this guide stays. The `_example` files
  keep their notes, because Pages CMS does not open them.
- **Pictures.** A picture box lets you upload a new file or pick one already
  in `public/art/`. Uploaded files are renamed to lowercase with hyphens.
- **An empty box removes that line.** For settings, that hides the thing.
  For page wording, the site's built-in wording comes back. To show no
  wording at all, edit the file by hand and write `""`.
- **New entries are named for you.** A character is named after its name. A
  breakdown is named after its title. Updates and videos are named after
  their date and title. A gallery piece is named after the date and time you
  made it.
- **A new series asks for its name.** The "Filename" box starts as
  `series-` plus today's date. Change it to a short name such as
  `crowned-figure.yml`. That name is the web address, and it is what you
  type into the "Series" box of each piece that belongs to it.
- **Gallery dates.** The date box asks for a full day. Pick any day in the
  right month. Only the year and month are saved.
- **Patreon posts, TikToks and X posts** are not in Pages CMS. They are
  brought over automatically. To hide one, use Pages > Patreon, Pages >
  Videos or Pages > Updates.
- The forms are set up in the file `.pages.yml` at the top of the
  repository. Pages CMS has its own "Settings" page that opens that file.
  You do not need it. Leave it alone.
