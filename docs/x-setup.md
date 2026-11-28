# Showing your X posts on the site

Once this is set up, the site checks your X (Twitter) account every 30
minutes and copies over your own recent posts that have a picture, a video
or a GIF. You never have to touch the site when you post.

- **Posts with pictures** show their pictures, your text, the date, and a
  link to the post on X.
- **Posts with a video or GIF** show the still preview picture with a play
  mark. Clicking it opens the post on X. The video itself is never copied.
- **Replies, reposts and posts without any picture** are left out.

**This one costs a little money.** Unlike Patreon, X charges for letting a
website read posts — even your own. With the normal settings it comes to
roughly **$3 a month**, paid to X in advance as "credits". The details, and
how to make it cheaper, are in [What it costs](#what-it-costs).

> **Don't want to pay X anything?** You don't need any of this. Post an
> update by hand instead: upload the picture, write a line or two, and paste
> the link to your post on X into the text. See "Post an update" in
> `content/README.md`. It costs nothing; it just isn't automatic.

Setup takes about fifteen minutes and you only do it once. You need to be
logged in to **X** (with the account your art is on) and to **GitHub**, and
you need a bank card for the credits.

---

## Part 1 — Open a developer account at X

1. Go to <https://developer.x.com> and open the **Developer Console** (it
   lives at <https://console.x.com>). Sign in with your normal X account.
2. X asks you to accept its **Developer Agreement** and to say in a few
   words what you will use it for. Something like this is enough:
   `Showing my own posts and artwork on my own portfolio website.`
3. Click **New App** (X may call it "Create App"). Give it any name, for
   example `My website`, and a short description. If X asks you to create
   a "Project" first, do that — any name works — and create the app inside
   it.

## Part 2 — Buy credits

X only answers once the account has credits on it.

1. In the Developer Console, open the **billing / credits** page and buy
   the smallest amount offered. A few dollars last a long time here.
2. **Set a spending limit.** On the same page X lets you set the most you
   can spend per billing period (a month). Set it to something small, such
   as **$5**. This is your safety net: once it is reached, X simply stops
   answering until the next period instead of charging more.
3. **Leave "auto-recharge" off** unless you want X to top up from your card
   by itself. With it off, the worst that can happen is that the credits
   run out and the site stops receiving new posts until you add more (you
   are told when that happens).

## Part 3 — Copy the key

The "key" is a very long line of letters and numbers that lets the site
read posts. X calls it the **Bearer Token**.

1. In the Developer Console, open your app and find its **keys and
   tokens**.
2. Find **Bearer Token** and click to show or generate it.
3. Copy it straight away. **X shows it only once.** If you lose it, you can
   make a new one in the same place (the old one then stops working).

You do not need any of the other keys on that page.

> Treat this key like a password. Do not put it in an email, a chat message
> or a file on the site. The only place it goes is the GitHub box in Part 4.

## Part 4 — Give GitHub the key and your X name

1. Open your site's repository on GitHub.
2. Click **Settings** (top row of the repository page).
3. In the left menu click **Secrets and variables**, then **Actions**.
4. Click **New repository secret**.
5. In **Name** type exactly: `X_BEARER_TOKEN`
6. In **Secret** paste the Bearer Token you copied. Click **Add secret**.
7. Now click the **Variables** tab (next to "Secrets" on the same page),
   then **New repository variable**.
8. In **Name** type exactly: `X_USERNAME`
9. In **Value** type your X name without the @ — for `@yourname`, type
   `yourname`. Click **Add variable**.

GitHub hides the key from now on. Nobody can read it back, not even you —
you can only replace it. (Your X name is not a secret, which is why it goes
under "Variables".)

## Part 5 — Run it the first time

1. In the repository, click **Actions** (top row).
2. In the left list click **Sync X posts**.
   (If GitHub shows a button asking you to enable workflows, click it first.)
3. Click **Run workflow**, leave both boxes unticked, and click the green
   **Run workflow** button.
4. Wait a minute or two and refresh the page. A green tick means it worked.
5. A few minutes later your posts appear on the Updates page of the site.

That's it. From now on it runs by itself, twice an hour.

---

## What it costs

X charges **per post it hands over**: $0.005 (half a cent) each. It charges
for the same post at most once per day. X's price list is at
<https://docs.x.com/x-api/getting-started/pricing>, and **X can change its
prices** — the numbers here are from November 2026.

To keep the bill small, the site asks for as little as possible:

- **Every 30 minutes** it asks only: "anything newer than the newest post I
  already have?" When you have not posted, X hands over nothing and that
  costs nothing.
- **Twice a day** it reads your latest 20 posts again in full: at the
  first check after midnight and again in the hour after midday (both in
  UTC time; the midday one has two tries, at 12:17 and 12:47). That is how
  it notices posts you deleted or edited (see
  [The rules it follows for you](#the-rules-it-follows-for-you)).

Because X charges for the same post only once per day, reading the same 20
posts again at midday adds nothing to the bill. So a day normally costs
about:

> **(20 + the posts you made that day) × $0.005**

That is about **$0.10 a day, or $3 a month**, plus half a cent for each new
post. Posts without a picture count too: X hands them over (and charges)
before the site can see that there is no picture. The very first run also
pays one cent once, to look up your account.

**The honest worst case.** X calls its once-per-day rule a "soft
guarantee" — it says it applies in the vast majority of cases, not always.
If X did not apply it at all, each of the three full reads of a day would
be charged separately:

> **3 × 20 × $0.005 = $0.30 a day, about $9 a month**

and posts without pictures that are newer than your newest picture post
would be charged again at each 30-minute check on top of that. This is not
expected, but it is the reason to **set the spending limit in Part 2**: with
a limit of $5, that is the most X can ever take in a month, whatever
happens.

**To make it cheaper,** lower the number 20:

1. On GitHub: **Settings → Secrets and variables → Actions → Variables**.
2. **New repository variable**, name `X_MAX_POSTS`, value for example `10`.

| `X_MAX_POSTS` | Per day | About per month |
| --- | --- | --- |
| `20` (normal) | $0.10 | $3.00 |
| `10` | $0.05 | $1.50 |
| `5` | $0.025 | $0.75 |

Going below 5 saves nothing; X always hands over at least 5.

The catch: the site can only show the picture posts found **among your
latest `X_MAX_POSTS` posts**. If you write many posts without pictures in
between, fewer picture posts fit. If the site shows fewer than you would
like, raise the number instead (up to 100) — the cost rises with it.

You can watch what is actually being spent, post by post, in the Developer
Console.

## Good to know

- **New posts take up to about 35–40 minutes to show up**: up to 30 minutes
  until the next check, plus a few minutes for the site to rebuild. In a
  hurry? Do Part 5 again to check right now.
- **Deleted and edited posts** disappear or update at the next full check
  (just after midnight and just after midday, UTC), so normally within
  about 12 hours. To do it right now: **Actions → Sync X posts → Run
  workflow**, tick **Re-check everything now**, and run it.
- **Hiding a post, how many are shown, and 18+** are settings of the page,
  in `content/pages/updates.yml` (`xHide`, `xShown`, `xAdultMarker`,
  `xAllAdult`). Posts that X itself marks as sensitive are always kept
  behind the site's 18+ question.
- **Once a day you will see a small commit named "Sync X posts"** even if
  you posted nothing. That is the first check of the day writing down its
  date. The rest of the day (the midday check included), nothing is saved
  and the site is not rebuilt unless something changed on X.
- **If you change your @name on X**, change the `X_USERNAME` variable too
  (Part 4, step 7: click the variable and edit it).
- **Your X account must be public.** If your posts are protected (private),
  X will not hand them over.
- The folder `public/x` and the file `content/x/posts.json` are written by
  the robot. Don't edit them by hand; changes get overwritten.

## The rules it follows for you

X has rules for anyone who shows X posts on their own website
(<https://docs.x.com/developer-guidelines>). The sync and the site are built
to keep them, so you don't have to think about it:

- **A post you delete on X leaves the site within 24 hours**, as X
  requires — normally within about 12. That is what the two full checks a
  day are for: whenever you delete something, the next one is at most half
  a day away. Its pictures are removed from the site too. (GitHub sometimes
  starts a check late or skips one; that is why the midday check gets two
  tries. If you want a post gone right now, use **Re-check everything
  now**, described above.)
- **Every post links back to the post on X** and shows the date you posted
  it.
- **Your text is shown as you wrote it** — not shortened, not reworded. The
  only tidying is what X does itself when it shows a post: its `t.co` short
  links are swapped for the real links they stand for, and the extra link X
  adds at the end to point at the post's own picture is left off.
- **Nothing from X is shown inside a frame**, and videos are never copied:
  a video stays on X and the site only links to it.

One thing to keep in mind: this only holds **while the sync is running**.
If it is broken or paused for more than a day and you delete a post on X in
that time, take it off the site yourself (see
[Turning it off](#turning-it-off)).

## When it stops working

- **Your site keeps working** and keeps showing the posts it already had.
  It just stops receiving new ones.
- You are told **once**, not every 30 minutes:
  - GitHub sends one email saying the run **Sync X posts** failed.
  - An issue named **X sync needs attention** appears under the **Issues**
    tab of the repository. It says, in one line, what went wrong.
- While the problem lasts, the checks keep running quietly in the
  background. No more emails.
- As soon as a check works again, the issue gets the comment "Sync is
  working again." and **closes by itself**.

What the line in that issue means, and what to do:

- *"…out of credits or has reached its spending limit"*: the credits are
  used up, or the month's spending limit was reached. Open the Developer
  Console (<https://console.x.com>), look at the billing page, and add
  credits or raise the limit. Then run it once by hand (Part 5) or just
  wait for the next check.
- *"X rejected the Bearer Token"*: the key no longer works (for example
  because a new one was generated). Make a new Bearer Token (Part 3), then
  on GitHub go to **Settings → Secrets and variables → Actions**, click
  `X_BEARER_TOKEN`, paste the new key and save.
- *"X refused access (HTTP 403)"*: X did not let the app read posts. The
  line quotes what X said. Check that the app exists in the Developer
  Console and that the account has credits. If it mentions an **IP
  allowlist**: that is a setting in the Developer Console (Settings → IP
  allowlist) that only lets certain computers in. It must be empty,
  because GitHub's computers change all the time.
- *"X found no account called @…"*: the `X_USERNAME` variable has a typo.
- *"X would not hand over the posts"*: usually the account is protected
  (private) or suspended.
- *"X returned no posts at all although the site has some"*: a safety stop,
  so a hiccup at X cannot empty your site. If your account really has no
  posts any more: **Actions → Sync X posts → Run workflow**, tick **My X
  account really has no posts now**, and run it.
- *"Could not reach X"*, *"X is having trouble"* or *"X asked us to slow
  down"*: X was down or busy for a moment. Nothing to do; the next check
  tries again and the issue closes by itself.
- *"X did not accept the request"* or *"unexpected error"*: X has probably
  changed something on its side. First check your credits in the Developer
  Console; if those are fine, ask for help and pass on the line from the
  issue.

GitHub also pauses scheduled jobs in repositories that have had no activity
for 60 days. If GitHub emails you about that, open **Actions → Sync X
posts** and click **Enable workflow**.

## Turning it off

- **Pause it:** **Actions → Sync X posts →** the **⋯** button (top right)
  **→ Disable workflow**. X charges nothing while it is paused. Posts
  already on the site stay as they are — which also means posts you delete
  on X stay on the site. For more than a day or two, remove them as well:
- **Remove the posts from the site:** pause it first (otherwise they come
  back at the next check). Then open `content/x/posts.json` on GitHub,
  click the bin icon (**Delete file**) and confirm. You can delete the
  `public/x` folder's pictures the same way. To take off **one** post only,
  paste its link into `xHide` in `content/pages/updates.yml` instead.
- **Cut the connection completely:** delete the secret `X_BEARER_TOKEN` on
  GitHub, then delete the app in the X Developer Console. The old key is
  useless from that moment, and nothing more can be charged. Credits you
  have not used stay with X; check X's terms before buying a large amount.

## What I could not confirm

This was built from X's published documentation (read on 28 November 2026)
and tested against a stand-in for X, **not against the real X**, because
that needs a paid developer account. These points are therefore honest
unknowns. None of them can damage the site — if one turns out wrong, the
sync reports it as described above and the site keeps what it had.

- **The exact names of the buttons** in X's Developer Console (Parts 1–3),
  whether it asks for a "Project", and the smallest amount of credits X
  sells. X advertises $20 of free credits for new accounts after a first
  purchase, but says this is still being rolled out — don't count on it.
- **That X really charges only once a day for the same post.** X states
  this but calls it a "soft guarantee". The normal cost estimate relies on
  it in two places: the midday re-read of your latest posts, and posts
  without pictures that are newer than your newest picture post (they are
  handed over again at every check until the next picture post). "The
  honest worst case" under [What it costs](#what-it-costs) says what it
  would cost otherwise. The spending limit from Part 2 is what protects
  you if X counts differently.
- **Whether the pictures attached to a post are charged separately.** X's
  price list only names posts, so the estimate assumes they are not.
- **How X counts "the latest 20".** Replies and reposts are excluded; X's
  documentation does not say whether it then still returns a full 20.
- **What exactly X answers when the credits run out.** The sync recognises
  the answers that seem likely. If X words it differently, the issue will
  say "unexpected error" instead of "out of credits" — so when in doubt,
  look at your credits first.
- **Two spellings in X's own documentation** for one part of the request
  (X is renaming "tweet" to "post"). The sync tries both; the only effect
  of a wrong first guess is one wasted, uncharged request per check.
- **The address for the large version of a picture.** If X refuses it, the
  sync falls back to the normal-sized picture X links to.
- **How strictly X reads its own display rules.** They say posts may be
  shown directly (not in a frame), unedited, with their date, with X named
  as the source, and removed within 24 hours of deletion — all of which is
  done. They do not spell out whether keeping a copy of your own pictures
  on your own site needs anything more. It is your own work, so this is
  unlikely to matter, but it is X's call.
