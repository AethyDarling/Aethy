"use client";

import type { XPost } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { fill, formatDate } from "@/lib/text";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";

// The X section of the updates page: the artist's newest X posts with
// pictures, brought over by the automatic sync (content/x/posts.json),
// newest first, as a grid of cards. The pictures are copies kept on this
// site, and each one is itself the link to the post on X.
//
// Three things here follow X's rules for showing its posts elsewhere and
// should stay as they are:
//   - the text of a post is shown exactly as written: never shortened,
//     never clamped, never reworded;
//   - every post shows when it was posted and links back to the post;
//   - nothing from X is put in an iframe and none of X's scripts are
//     loaded. A post's video is never hosted or played here: its preview
//     picture is shown with a play mark, and the click goes to X.
//
// A post flagged nsfw (X's own "sensitive" mark, or the settings in
// content/pages/updates.yml) is filtered out of the data BEFORE render
// unless the visitor has confirmed 18+: no picture, no text, no link.
// The 18+ switch itself belongs to the page (UpdateFeed), not this section.

type Text = PageText["updates"];

// Extra pictures shown under the main one; past this, a "+N" count.
const MAX_THUMBS = 3;

/** Only ever link out to a plain web address. */
function webAddress(url: string): string | undefined {
  const clean = url.trim();
  return /^https?:\/\//i.test(clean) ? clean : undefined;
}

const isVideo = (type: string) => type === "video" || type === "animated_gif";

export default function XPosts({
  posts,
  profileUrl,
  text,
  className = "",
}: {
  posts: XPost[];
  profileUrl: string;
  text: Text;
  className?: string;
}) {
  const { showNsfw } = useNsfw();
  const { site, labels } = useSite();

  const visible = posts.filter((p) => (showNsfw || !p.nsfw) && p.media.length > 0);
  if (visible.length === 0) return null;

  const profileHref = text.xProfileLink ? webAddress(profileUrl) : undefined;
  const fallbackAlt = fill(labels.accessibility.artworkAlt, { artist: site.artistName });

  return (
    <section aria-labelledby={text.xTitle ? "x-posts-title" : undefined} className={className || undefined}>
      {(text.xTitle || profileHref) && (
        <div className="flex items-end justify-between gap-6 pb-4 mb-8 border-b border-line">
          {text.xTitle && (
            <h3 id="x-posts-title" className="font-display text-2xl sm:text-3xl text-bone">
              {text.xTitle}
            </h3>
          )}
          {profileHref && (
            <a
              href={profileHref}
              target="_blank"
              rel="noopener noreferrer"
              className="draw-link shrink-0 ml-auto mb-1 text-sm text-muted hover:text-bone transition-colors"
            >
              {text.xProfileLink}
            </a>
          )}
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12 items-start">
        {visible.map((post) => (
          <article key={post.id} className="min-w-0 flex flex-col">
            <Post post={post} text={text} badge={labels.ageGate.badge} fallbackAlt={fallbackAlt} />
          </article>
        ))}
      </div>
    </section>
  );
}

// The flat play mark: the same bordered square the video player uses,
// in two sizes. Decoration only; the label beside it says "Video".
function PlayMark({ small = false }: { small?: boolean }) {
  return (
    <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
      <span
        className={`flex items-center justify-center border border-bone bg-ink text-bone transition-colors group-hover:bg-bone group-hover:text-ink group-focus-visible:bg-bone group-focus-visible:text-ink ${
          small ? "h-6 w-6" : "h-14 w-14 sm:h-16 sm:w-16"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className={small ? "h-3 w-3" : "h-5 w-5 sm:h-6 sm:w-6"}
          fill="currentColor"
        >
          <path d="M8 5v14l11-7z" />
        </svg>
      </span>
    </span>
  );
}

// One post: its first picture on top (the link to the post), any further
// pictures as a small row beneath, then the post's own words, the day it
// was posted and a link to it.
function Post({
  post,
  text,
  badge,
  fallbackAlt,
}: {
  post: XPost;
  text: Text;
  badge: string;
  fallbackAlt: string;
}) {
  const href = webAddress(post.url);
  const main = post.media[0];
  const extras = post.media.slice(1);
  const thumbs = extras.slice(0, MAX_THUMBS);
  const more = extras.length - thumbs.length;
  // Real sizes let the browser hold the right space before the picture
  // arrives; a size the sync could not read is left off.
  const sized = main.width > 0 && main.height > 0;

  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="trace group relative block border border-line bg-surface"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={main.image}
          alt={main.alt || fallbackAlt}
          width={sized ? main.width : undefined}
          height={sized ? main.height : undefined}
          loading="lazy"
          decoding="async"
          className="trace-img block w-full h-auto max-h-[32rem] object-cover"
        />
        {isVideo(main.type) && (
          <>
            <PlayMark />
            {text.xVideo && (
              <span className="absolute top-3 left-3 font-sans text-[0.6rem] uppercase tracking-[0.08em] text-muted bg-ink/80 px-2 py-1">
                {text.xVideo}
              </span>
            )}
          </>
        )}
        {post.nsfw && (
          <span className="absolute top-2 right-2 font-sans text-[0.6rem] uppercase tracking-[0.08em] bg-ink text-mint border border-mint px-1.5 py-0.5">
            {badge}
          </span>
        )}
      </a>

      {/* The remaining pictures. One link for the whole row, kept out of
          the tab order: the picture above and the link below already go
          to the same post. */}
      {thumbs.length > 0 && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={-1}
          aria-hidden
          className="group grid grid-cols-4 gap-2 mt-2"
        >
          {thumbs.map((m, i) => (
            <span
              key={`${i}-${m.image}`}
              className="relative block border border-line transition-colors group-hover:border-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={m.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="block w-full aspect-square object-cover"
              />
              {isVideo(m.type) && <PlayMark small />}
            </span>
          ))}
          {more > 0 && (
            <span className="flex aspect-square items-center justify-center border border-line bg-surface text-sm text-muted transition-colors group-hover:border-muted">
              +{more}
            </span>
          )}
        </a>
      )}

      <div className="pt-4">
        {/* The post's own words, whole and unchanged. */}
        {post.text && (
          <p className="text-bone text-sm leading-relaxed whitespace-pre-line break-words mb-3">
            {post.text}
          </p>
        )}
        <p className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-sm text-muted">
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt.slice(0, 10))}</time>
          {href && text.viewOnX && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="draw-link inline-block text-sm text-muted hover:text-bone transition-colors"
            >
              {text.viewOnX}
            </a>
          )}
        </p>
      </div>
    </>
  );
}
