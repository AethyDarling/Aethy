# Showing your TikTok videos on the site

Once this is set up, the site checks your TikTok account every 30 minutes
and copies your newest videos over by itself. You never have to touch the
site when you post.

- Each video shows its **cover picture, caption and date**, with a link to
  the video on TikTok.
- Only videos that are **public** on your TikTok profile are copied.
- The site keeps your **newest 60** videos.

> **Please read this first.** Unlike Patreon, TikTok makes you register a
> small "developer app" before it hands out your own videos, and TikTok
> decides whether that app is allowed. I could not test this with a real
> TikTok account, so a few things are honestly uncertain. They are listed
> at the end under [What I could not confirm](#what-i-could-not-confirm).
>
> **There is a simple alternative that needs no setup at all:** add a
> TikTok by hand. Copy `content/videos/_example.yml`, paste the video's
> link, save. If the steps below turn out to be a dead end, nothing is lost
> and that way keeps working.

Setup takes about half an hour and you only do it once. Use a computer, not
a phone. You need to be logged in to **TikTok** and to **GitHub**.

---

## Part 1 — Create an app on TikTok

The "app" is only a registration form. It gives you two values, a **Client
key** and a **Client secret**, that let the site ask TikTok for your videos.

TikTok changes the look of these pages now and then. If a button is named a
little differently from what is written here, pick the closest match.

1. Open <https://developers.tiktok.com> and click **Log in** (top right).
   Log in with your normal TikTok account and accept the developer terms if
   asked.
2. Click your profile picture (top right), then **Manage apps**, then
   **Connect an app**. If it asks who owns the app, choose yourself. As the
   name type anything, for example `My website`.
3. At the top of the app's page there is a switch between **Production**
   and **Sandbox**. Switch it to **Sandbox** and click **Create Sandbox**.
   Give it any name, for example `Website`. *(Sandbox means: only for your
   own account, no review by TikTok.)*
4. Fill in the basic details TikTok marks as required: a picture as the app
   icon, a category, a short description (for example `Shows my own TikTok
   videos on my portfolio website`). As the platform choose **Web** and type
   your website address, `https://aethy.studio`.
5. Click **Add products** and add two: **Login Kit** and **Display API**.
6. In the **Login Kit** box find **Redirect URI** (under **Web**) and type
   exactly, including the last slash:

   ```
   https://aethy.studio/connect/tiktok/
   ```

7. Look at the **Scopes** list. It must contain `user.info.basic` and
   `video.list`. They are normally added together with the two products; if
   one is missing, add it.
8. Open **Sandbox settings**, find **Target users**, click **Add account**
   and log in with your TikTok account. This tells TikTok that your own
   account may use the app. (TikTok says it can take up to an hour before
   the account shows up in the list.)
9. Click **Apply changes** (or **Save**).
10. Find **Credentials** on the same page, with the switch still on
    **Sandbox**. You will see the **Client key** and the **Client secret**.
    Keep this page open for Part 2.

> Treat the Client secret like a password. Do not put it in an email, a chat
> message or a file on the site. The only place it goes is the GitHub box in
> Part 2.

## Part 2 — Give the keys to GitHub

1. Open your site's repository on GitHub and click **Settings** (top row),
   then **Secrets and variables** in the left menu, then **Actions**.
2. Click **New repository secret**. In **Name** type exactly
   `TIKTOK_CLIENT_KEY`, in **Secret** paste the **Client key**, and click
   **Add secret**.
3. Do the same again with the name `TIKTOK_CLIENT_SECRET` and the **Client
   secret**.
4. Check that the list also contains a secret named `GH_SECRETS_PAT`. If you
   already created it for Patreon ("Optional: let it renew the key by
   itself" in `docs/patreon-setup.md`), you are done: the same one is used
   for both. If it is not there, create it now with the steps in the box
   below.

GitHub hides these values from now on. Nobody can read them back, not even
you — you can only replace them.

> **Creating `GH_SECRETS_PAT`** (only if it does not exist yet)
>
> TikTok's keys are short-lived: the robot has to renew them about every two
> hours and store the new ones in your GitHub secrets. This token is what
> allows it to do that. For TikTok it is **required**, not optional.
>
> 1. On GitHub click your profile picture (top right) → **Settings**.
> 2. At the bottom of the left menu click **Developer settings**.
> 3. Click **Personal access tokens → Fine-grained tokens → Generate new
>    token**.
> 4. Give it a name such as `Site sync`, and pick the longest expiration
>    offered (**No expiration** if GitHub offers it).
> 5. Under **Repository access** choose **Only select repositories** and
>    pick your site's repository.
> 6. Under **Permissions → Repository permissions**, find **Secrets** and
>    set it to **Read and write**. Leave everything else alone.
> 7. Click **Generate token**, copy the value, and add it as the secret
>    `GH_SECRETS_PAT` (the same way as in step 2 above).

When you are finished, the secrets list contains these three. Two more are
added by the robot itself in Part 3 — you never type those:

| Name | Where it comes from |
| --- | --- |
| `TIKTOK_CLIENT_KEY` | You: **Client key** from the TikTok app page |
| `TIKTOK_CLIENT_SECRET` | You: **Client secret** from the same page |
| `GH_SECRETS_PAT` | You: the GitHub token from the box above |
| `TIKTOK_REFRESH_TOKEN` | Written by the robot (Part 3), renewed by itself |
| `TIKTOK_ACCESS_TOKEN` | Written by the robot (Part 3), renewed by itself |

## Part 3 — Connect your TikTok account

In this part TikTok shows you a one-time code, and you hand that code to
GitHub. **The code only works for a few minutes**, so the GitHub page is
opened first and kept ready.

1. In your repository on GitHub click **Actions** (top row), then **Connect
   TikTok** in the left list, then **Run workflow**. A small form with two
   boxes opens. Leave it open and do not click the green button yet.
   (If GitHub shows a button asking you to enable workflows, click it
   first.)
2. Open a **new browser tab** and go to
   <https://aethy.studio/connect/tiktok/>
3. Paste the **Client key** from Part 1 into the box (the Client *key*, not
   the secret) and click **Continue to TikTok**.
4. TikTok asks you to log in (if you are not already) and to allow the app
   to see your profile and your videos. Leave every permission switched on
   and click **Authorize** (or **Continue**). TikTok sends you back to the
   page on your site.
5. The page now shows your one-time code. Click **Copy**.
6. Go back to the GitHub tab from step 1. Paste the code into the box named
   **code**, leave the second box as it is, and click the green **Run
   workflow** button.
7. Wait about a minute and refresh the page. A green tick next to **Connect
   TikTok** means your account is connected. A red cross means it did not
   work: click the run to read why, then start Part 3 again from step 1 (you
   need a fresh code every time).

About that code: the robot hides it in the run's log, but what you type
into a GitHub form may still be visible to people who can open that run's
page. That is harmless here: the code works exactly once, runs out after a
few minutes, and is useless to anyone who does not also have your Client
secret. The connect page itself sends it nowhere; it only shows it to you.

## Part 4 — Run it the first time

1. Click **Actions**, then **Sync TikTok videos** in the left list.
2. Click **Run workflow**, leave everything as it is, and click the green
   **Run workflow** button.
3. Wait a minute or two and refresh the page. A green tick means it worked.
   A few minutes later your videos appear on the site's Videos page.

That's it. From now on it runs by itself, twice an hour. If nothing changed
on TikTok, nothing happens and the site is not rebuilt.

**Look at the site once after this first run** and make sure only videos you
want the public to see are there (see the last section for why).

---

## Good to know

- **New videos take up to about 35–40 minutes to show up**: up to 30 minutes
  until the next check, plus a few minutes for the site to rebuild. In a
  hurry? Do Part 4 again to check right now.
- **Private videos, friends-only videos and drafts** are not copied.
- **Deleting a video on TikTok, or making it private,** removes it from the
  site at the next check. (Older versions of the site's files remain in the
  repository's history on GitHub, as with anything that was once public.)
- **Editing a caption** updates the site at the next check.
- **Cover pictures** are copied once and then kept. If you changed a
  video's cover on TikTok and the site still shows the old one, go to
  **Actions → Sync TikTok videos → Run workflow**, tick **Download every
  cover picture again**, and run it.
- **Hiding a single video, showing fewer of them, or marking them 18+** is
  done in `content/pages/videos.yml` (the lines starting with `tiktok`).
- **The keys renew themselves.** About every two hours the robot gets new
  keys from TikTok and stores them in your GitHub secrets. You will see
  `TIKTOK_REFRESH_TOKEN` and `TIKTOK_ACCESS_TOKEN` showing "updated a few
  hours ago" there. That is normal.
- The folder `public/tiktok` and the file `content/tiktok/videos.json` are
  written by the robot. Don't edit them by hand; changes get overwritten.

## When the connection stops working

- **Your site keeps working** and keeps showing the videos it already had.
  It just stops receiving new ones.
- You are told **once**, not every 30 minutes:
  - GitHub sends one email saying the run **Sync TikTok videos** failed.
  - An issue named **TikTok sync needs attention** appears under the
    **Issues** tab of the repository. It says, in one line, what went wrong.
- While the problem lasts, the checks keep running quietly in the
  background. No more emails.

What to do depends on that one line:

- *"Connect TikTok again"* or *"TikTok would not renew the connection"*:
  the connection to your TikTok account has run out. This happens if the
  site was paused for a long time, if you removed the app's access inside
  the TikTok app, and possibly about every six months even when everything
  is fine. **Do Part 3 again** (all seven steps). That is all.
- *"the GH_SECRETS_PAT secret is missing or no longer works"*: the GitHub
  token has expired. Create a new one (the box in Part 2) and paste it into
  the secret `GH_SECRETS_PAT`. Your TikTok connection is not affected, so
  you do not need to connect again.
- *"TikTok issued new tokens but they could not be stored"* (shown on a
  failed run rather than in the issue): the same GitHub token problem, but
  noticed too late. Replace `GH_SECRETS_PAT` as above, **then** do Part 3
  again.
- *"did not accept the app's Client key and Client secret"*: copy both
  again from the TikTok app page (Part 1, step 10) into the secrets
  `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET`, then do Part 3 again.
- *"not allowed to read the video list"* or *"TikTok refused access"*:
  check that **Display API** and the scope `video.list` are still on the
  TikTok app page (Part 1, steps 5 and 7), then do Part 3 again and leave
  every permission switched on. If it keeps happening, see
  [What I could not confirm](#what-i-could-not-confirm).
- *"Could not reach TikTok"*, *"TikTok is having trouble"* or *"asked us to
  slow down"*: TikTok was down or busy for a moment. Nothing to do; the
  next check tries again and the issue closes by itself.
- *"TikTok returned no videos at all"*: a safety stop so a TikTok hiccup
  cannot empty your site. If it keeps happening, ask for help.

As soon as a check works again, the issue gets the comment "Sync is working
again." and **closes by itself**. You don't have to tidy anything up.

GitHub also pauses scheduled jobs in repositories that have had no activity
for 60 days. If GitHub emails you about that, open **Actions → Sync TikTok
videos** and click **Enable workflow**.

## Turning it off

- **Pause it:** **Actions → Sync TikTok videos →** the **⋯** button (top
  right) **→ Disable workflow**. Videos already on the site stay as they
  are. Turn it back on from the same place. (After a pause of several
  months TikTok will want you to connect again: Part 3.)
- **Remove the videos from the site too:** open
  `content/tiktok/videos.json` on GitHub, click the pencil, change it so the
  videos list is empty — `"videos": []` — and save. You can also delete the
  `public/tiktok` folder. Or simply set `tiktokShown: 0` in
  `content/pages/videos.yml` to hide the section.
- **Cut the connection completely:** delete the secrets
  `TIKTOK_REFRESH_TOKEN`, `TIKTOK_ACCESS_TOKEN`, `TIKTOK_CLIENT_KEY` and
  `TIKTOK_CLIENT_SECRET` on GitHub (keep `GH_SECRETS_PAT` if Patreon uses
  it). Then, in the TikTok app on your phone, open **Settings and privacy →
  Security & permissions → Manage app permissions** and remove the app. You
  can also delete the app on <https://developers.tiktok.com>.

## What I could not confirm

Everything on the site's side was tested against a stand-in for TikTok that
behaves the way TikTok's documentation describes. It could not be tested
with a real TikTok app. These points are uncertain:

- **Sandbox may not be enough.** TikTok's documentation says Sandbox lets
  you try an app with your own account without a review, and it does not
  list the Display API among the things Sandbox cannot do. But another page
  of the same documentation lists "approval" as a requirement for the
  Display API. If Part 3 or Part 4 fails with *"TikTok refused access"* or
  *"not allowed to read the video list"*, or TikTok's own page shows an
  error after you log in, this is the likely reason.
- **If a review is needed, TikTok may say no.** To leave Sandbox the app
  has to be submitted for review. TikTok's review rules say apps "must not
  be for private or personal use", and they ask for a privacy policy page,
  a terms of service page and a demo video. A personal portfolio site may
  simply be refused. In that case use the alternative from the top of this
  guide: add TikToks by hand in `content/videos/`.
- **How long a connection lasts.** TikTok says the long-lived key is good
  for 180 days. I could not confirm whether the automatic renewals keep
  pushing that date forward. Worst case you repeat Part 3 about twice a
  year, after the one email described above.
- **Only public videos.** TikTok's documentation describes this list as
  your public posts, and the site was built on that. Since it could not be
  checked with a real account, look at the site after the first run. If a
  video shows up that should not be public, add its link to `tiktokHide:`
  in `content/pages/videos.yml` and ask for help.
- **Cover pictures.** TikTok's picture links stop working after six hours,
  so the robot downloads each cover once. I could not check that TikTok's
  picture servers accept downloads from GitHub. If they do not, the videos
  still appear, just without their cover.
- **How long the one-time code is valid.** TikTok does not state it clearly
  ("a few minutes"). That is why Part 3 has you open the GitHub form first.
- **The names of the buttons** on TikTok's developer pages in Part 1. They
  were taken from TikTok's documentation, not from a real walk-through.
- **Keys from Sandbox and from Production may differ.** If the app is ever
  moved out of Sandbox, copy the Client key and Client secret again
  (Part 2, steps 2 and 3) and connect again (Part 3).
