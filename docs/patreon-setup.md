# Showing your Patreon posts on the site

Once this is set up, the site checks your Patreon page every 30 minutes and
copies your posts over by itself. You never have to touch the site when you
post.

- **Public posts** show their title, date, a short piece of the text, their
  pictures and/or video, and a link to the post on Patreon.
- **Patron-only posts stay locked.** The site shows only the title, the date
  and a link to the post on Patreon. Their text, pictures and videos are never
  copied anywhere.

Setup takes about ten minutes and you only do it once. You need to be logged
in to **Patreon** (with your creator account) and to **GitHub**.

---

## Part 1 — Get a key from Patreon

The "key" is a long line of letters and numbers that lets the site read your
list of posts. Patreon calls it the **Creator's Access Token**.

1. Log in to Patreon with your creator account, then open
   <https://www.patreon.com/portal/registration/register-clients>
2. Click **Create Client**.
3. Fill in the form. Only a few boxes matter:
   - **App Name**: anything, for example `My website`.
   - **Description**: anything, for example `Shows my posts on my website`.
   - **Redirect URIs**: type your website address, for example
     `https://your-site.com` (this box must not be empty, but it is not used).
   - **Client API Version**: choose **2**.
   - Leave everything else as it is, or empty.
4. Click **Create Client**. Your new client appears in the list.
5. Click the small arrow on the client to open it. You will see four values:
   **Client ID**, **Client Secret**, **Creator's Access Token** and
   **Creator's Refresh Token**.
6. Copy the **Creator's Access Token**. That is the only one you need.
   Keep the page open for Part 2.

> Treat this key like a password. Do not put it in an email, a chat message
> or a file on the site. The only place it goes is the GitHub box in Part 2.

## Part 2 — Give the key to GitHub

1. Open your site's repository on GitHub.
2. Click **Settings** (top row of the repository page).
3. In the left menu click **Secrets and variables**, then **Actions**.
4. Click **New repository secret**.
5. In **Name** type exactly: `PATREON_ACCESS_TOKEN`
6. In **Secret** paste the Creator's Access Token you copied.
7. Click **Add secret**.

GitHub hides the key from now on. Nobody can read it back, not even you —
you can only replace it.

## Part 3 — Run it the first time

1. In the repository, click **Actions** (top row).
2. In the left list click **Sync Patreon posts**.
   (If GitHub shows a button asking you to enable workflows, click it first.)
3. Click **Run workflow**, leave everything as it is, and click the green
   **Run workflow** button.
4. Wait a minute or two and refresh the page. A green tick means it worked.
5. A few minutes later your posts appear on the site.

That's it. From now on it runs by itself, twice an hour. If nothing changed on
Patreon, nothing happens and the site is not rebuilt.

---

## Good to know

- **New posts take up to about 35–40 minutes to show up**: up to 30 minutes
  until the next check, plus a few minutes for the site to rebuild. In a
  hurry? Do Part 3 again to check right now.
- **Drafts and scheduled posts** do not appear until they are published.
- **Pictures:** pictures you place *inside the text* of a public post are
  copied to the site. Patreon does not hand out a post's cover picture or
  gallery pictures to tools like this one, so the site tries to pick up the
  post's preview picture instead — that does not always work. If a public
  post shows up without its picture, add the picture inside the post text on
  Patreon as well.
- **Changing a post from public to patron-only** removes its text and
  pictures from the site at the next check. (Older versions of the site's
  files remain in the repository's history on GitHub, as with anything that
  was once public.)
- **Editing a public post** (title or text) updates the site at the next
  check. If you only swapped a picture and the site still shows the old one,
  go to **Actions → Sync Patreon posts → Run workflow**, tick **Download
  every picture again**, and run it.
- The folder `public/patreon` and the file `content/patreon/posts.json` are
  written by the robot. Don't edit them by hand; changes get overwritten.

## When the connection stops working

Patreon keys can stop working — some expire after a few weeks, and Patreon
sometimes replaces them. When that happens:

- GitHub sends an email saying the run **Sync Patreon posts** failed. (It
  goes to the GitHub account that last changed the schedule, and may repeat
  until the key is replaced. To stop the emails in the meantime, pause the
  sync — see "Turning it off" below.)
- **Your site keeps working** and keeps showing the posts it already had. It
  just stops receiving new ones.

To fix it:

1. Open <https://www.patreon.com/portal/registration/register-clients> and
   open your client (the small arrow).
2. Copy the **Creator's Access Token** shown there. If Patreon shows a button
   to refresh the token, click it first and copy the new one.
3. On GitHub go to **Settings → Secrets and variables → Actions**, click
   `PATREON_ACCESS_TOKEN`, paste the new key and save.
4. Run it once by hand (Part 3) and check for the green tick.

Other things that can show up in a failed run, and what they mean:

- *"Could not reach Patreon"* or *"Patreon is having trouble"*: Patreon was
  down for a moment. Nothing to do; the next check tries again.
- *"Patreon returned no posts at all"*: a safety stop so a Patreon hiccup
  cannot empty your site. If it keeps happening, ask for help.

GitHub also pauses scheduled jobs in repositories that have had no activity
for 60 days. If GitHub emails you about that, open **Actions → Sync Patreon
posts** and click **Enable workflow**.

## Optional: let it renew the key by itself

You can skip this. It is only worth doing if the key keeps expiring and
pasting a new one becomes annoying. It needs four more secrets, added the
same way as in Part 2:

| Name | What to paste |
| --- | --- |
| `PATREON_REFRESH_TOKEN` | **Creator's Refresh Token** from the Patreon client page |
| `PATREON_CLIENT_ID` | **Client ID** from the same page |
| `PATREON_CLIENT_SECRET` | **Client Secret** from the same page |
| `GH_SECRETS_PAT` | A GitHub token that is allowed to update secrets (steps below) |

When you add these, also paste a fresh `PATREON_ACCESS_TOKEN` at the same
time, so all the Patreon values come from the same visit to the page.

To create the `GH_SECRETS_PAT` value:

1. On GitHub click your profile picture (top right) → **Settings**.
2. At the bottom of the left menu click **Developer settings**.
3. Click **Personal access tokens → Fine-grained tokens → Generate new
   token**.
4. Give it a name such as `Patreon sync`, and pick the longest expiration
   offered.
5. Under **Repository access** choose **Only select repositories** and pick
   your site's repository.
6. Under **Permissions → Repository permissions**, find **Secrets** and set
   it to **Read and write**. Leave everything else alone.
7. Click **Generate token**, copy the value, and add it as the secret
   `GH_SECRETS_PAT`.

With these in place, when Patreon rejects the old key the robot asks Patreon
for a new one, saves it back into your GitHub secrets and carries on. (This
GitHub token has an expiry date of its own; when it runs out, the robot goes
back to emailing you as described above.)

## Turning it off

- **Pause it:** **Actions → Sync Patreon posts →** the **⋯** button (top
  right) **→ Disable workflow**. Posts already on the site stay as they are.
  Turn it back on from the same place.
- **Remove the posts from the site too:** open `content/patreon/posts.json`
  on GitHub, click the pencil, change it so the posts list is empty —
  `"posts": []` — and save. You can also delete the `public/patreon` folder.
- **Cut the connection completely:** delete the secret
  `PATREON_ACCESS_TOKEN` on GitHub (and the optional ones, if you added
  them), then delete the client on the Patreon page from Part 1. The old key
  is useless from that moment.
