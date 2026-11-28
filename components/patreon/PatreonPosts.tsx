"use client";

import type { PatreonPost } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { fill, formatDate } from "@/lib/text";
import { parseVideoUrl } from "@/lib/video";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";
import NsfwToggle from "@/components/NsfwToggle";
import VideoEmbed from "@/components/media/VideoEmbed";

// The Patreon page: the button to the artist's Patreon, then the synced
// posts as a grid of cards, newest first (the loader has already sorted
// them). Patron-only posts show a padlock card and nothing of their
// content; public posts show their picture, which is itself the link to
// the post on Patreon. A post flagged nsfw is filtered out of the data
// BEFORE render unless the visitor has confirmed 18+, so neither its
// picture, its title, nor its player ever mounts ahead of consent.

type Text = PageText["patreon"];

// Extra pictures shown under the main one; past this, the last cell
// becomes a "+N" count.
const MAX_THUMBS = 4;

/** Only ever link out to a plain web address. */
function webAddress(url: string): string | undefined {
  const clean = url.trim();
  return /^https?:\/\//i.test(clean) ? clean : undefined;
}

function postDate(post: PatreonPost) {
  return (
    <time dateTime={post.publishedAt}>{formatDate(post.publishedAt.slice(0, 10))}</time>
  );
}

export default function PatreonPosts({
  posts,
  patreonUrl,
  text,
}: {
  posts: PatreonPost[];
  patreonUrl: string;
  text: Text;
}) {
  const { showNsfw } = useNsfw();
  const { site, labels } = useSite();

  const visible = posts.filter((p) => showNsfw || !p.nsfw);
  const hasAdult = posts.some((p) => p.nsfw);
  const visitHref = text.visitButton ? webAddress(patreonUrl) : undefined;
  const fallbackAlt = fill(labels.accessibility.artworkAlt, { artist: site.artistName });

  return (
    <>
      {(visitHref || hasAdult) && (
        <div className="flex flex-wrap items-center gap-4 mb-10 sm:mb-12">
          {visitHref && (
            <a
              href={visitHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block border border-bone text-bone text-sm px-5 py-3 hover:bg-bone hover:text-ink transition-colors"
            >
              {text.visitButton}
            </a>
          )}
          {hasAdult && (
            <span className="ml-auto">
              <NsfwToggle show={hasAdult} />
            </span>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="border border-line p-10 text-center">
          <p className="text-muted text-sm">{text.empty}</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12 items-start">
          {visible.map((post) => (
            <article key={post.id} className="min-w-0 flex flex-col">
              {post.locked ? (
                <LockedPost post={post} text={text} />
              ) : (
                <PublicPost
                  post={post}
                  text={text}
                  badge={labels.ageGate.badge}
                  fallbackAlt={fallbackAlt}
                />
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

// A patron-only post: a flat panel with the padlock where the picture
// would be, then title and date. Nothing of the post's content is shown.
// The whole panel is the link to the post on Patreon.
function LockedPost({ post, text }: { post: PatreonPost; text: Text }) {
  return (
    <a
      href={webAddress(post.url)}
      target="_blank"
      rel="noopener noreferrer"
      className="trace group flex flex-1 flex-col min-h-[18rem] border border-line bg-surface p-6 sm:p-8"
    >
      <span className="flex flex-1 flex-col items-center justify-center gap-3 pb-6 text-muted">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          aria-hidden
        >
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          <path d="M5 11h14v9H5z" />
        </svg>
        <span className="font-sans text-[0.7rem] uppercase tracking-[0.08em] text-center">
          {text.lockedLabel}
        </span>
      </span>

      {post.title && (
        <h3 className="font-display text-xl sm:text-2xl text-bone leading-snug break-words mb-1.5">
          {post.title}
        </h3>
      )}
      <span className="block text-sm text-muted">{postDate(post)}</span>

      <span className="mt-4 text-sm text-muted transition-colors group-hover:text-bone group-focus-visible:text-bone">
        {text.lockedLink}
      </span>
    </a>
  );
}

// A public post: its video or first picture on top, any further pictures
// as a small row beneath, then title, date, the opening lines and a link.
// Every picture links to the post on Patreon.
function PublicPost({
  post,
  text,
  badge,
  fallbackAlt,
}: {
  post: PatreonPost;
  text: Text;
  badge: string;
  fallbackAlt: string;
}) {
  const href = webAddress(post.url);

  // A video the site can play goes on top and every picture drops to the
  // small row. One it can't play (some other host) becomes a plain link
  // beside the link to the post.
  const video = post.video ? parseVideoUrl(post.video) : null;
  const playable = video !== null && video.provider !== "link";
  const videoHref = video !== null && video.provider === "link" && video.url ? video.url : undefined;
  const mainImage = playable ? undefined : post.images[0];
  const extras = playable ? post.images : post.images.slice(1);
  const thumbs = extras.length > MAX_THUMBS ? extras.slice(0, MAX_THUMBS - 1) : extras;
  const more = extras.length - thumbs.length;
  const hasMedia = playable || mainImage !== undefined || extras.length > 0;

  const ageBadge = "font-sans text-[0.6rem] uppercase tracking-[0.08em] bg-ink text-mint border border-mint px-1.5 py-0.5";

  return (
    <>
      {playable && (
        <VideoEmbed
          url={post.video}
          title={post.title || fallbackAlt}
          playLabel={text.play}
          openLabel={text.open}
        />
      )}

      {mainImage && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="trace relative block border border-line"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mainImage}
            alt={post.title || fallbackAlt}
            loading="lazy"
            decoding="async"
            className="trace-img block w-full aspect-[4/5] object-cover"
          />
          {post.nsfw && (
            <span className={`absolute top-2 right-2 ${ageBadge}`}>{badge}</span>
          )}
        </a>
      )}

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
          className={`group grid grid-cols-4 gap-2 ${playable || mainImage ? "mt-2" : ""}`}
        >
          {thumbs.map((src, i) => (
            <span
              key={`${i}-${src}`}
              className="block border border-line transition-colors group-hover:border-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt=""
                loading="lazy"
                decoding="async"
                className="block w-full aspect-square object-cover"
              />
            </span>
          ))}
          {more > 0 && (
            <span className="flex aspect-square items-center justify-center border border-line bg-surface text-sm text-muted transition-colors group-hover:border-muted">
              +{more}
            </span>
          )}
        </a>
      )}

      <div className={hasMedia ? "pt-4" : "border-t border-line pt-5"}>
        {post.title && (
          <h3 className="font-display text-xl sm:text-2xl text-bone leading-snug break-words mb-1.5">
            {post.title}
          </h3>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          {postDate(post)}
          {post.nsfw && !mainImage && <span className={ageBadge}>{badge}</span>}
        </p>
        {post.excerpt && (
          <p className="text-muted text-sm leading-relaxed break-words line-clamp-4 mt-3">
            {post.excerpt}
          </p>
        )}
        {((href && text.publicLink) || (videoHref && text.open)) && (
          <p className="flex flex-wrap gap-x-6 gap-y-2 mt-4">
            {href && text.publicLink && (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="draw-link inline-block text-sm text-muted hover:text-bone transition-colors"
              >
                {text.publicLink}
              </a>
            )}
            {videoHref && text.open && (
              <a
                href={videoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="draw-link inline-block text-sm text-muted hover:text-bone transition-colors"
              >
                {text.open}
              </a>
            )}
          </p>
        )}
      </div>
    </>
  );
}
