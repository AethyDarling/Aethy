"use client";

import type { Update } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { formatDate } from "@/lib/text";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";
import NsfwToggle from "@/components/NsfwToggle";
import VideoEmbed from "@/components/media/VideoEmbed";

// The updates feed: one column at a reading measure, newest first (the
// loader has already sorted them), hairlines between entries. An update
// flagged nsfw is filtered out of the data BEFORE render unless the visitor
// has confirmed 18+: no picture, no title, no text, no player.
//
// The body of an update is the Markdown from the artist's own file in
// content/updates/, already turned into HTML at build time; its typography
// is the `.update-body` block at the end of app/globals.css.
export default function UpdateFeed({
  updates,
  text,
}: {
  updates: Update[];
  text: PageText["updates"];
}) {
  const { showNsfw } = useNsfw();
  const { labels } = useSite();

  const visible = updates.filter((u) => showNsfw || !u.nsfw);
  const hasAdult = updates.some((u) => u.nsfw);

  return (
    <div className="max-w-2xl">
      {hasAdult && (
        <div className="flex justify-end mb-6">
          <NsfwToggle show={hasAdult} />
        </div>
      )}

      {visible.length === 0 && (
        <div className="border border-line p-10 text-center">
          <p className="text-muted text-sm">{text.empty}</p>
        </div>
      )}

      {visible.map((u) => (
        <article
          key={u.slug}
          id={u.slug}
          className="min-w-0 space-y-8 py-12 sm:py-16 first-of-type:pt-0 last-of-type:pb-0 border-b border-line last-of-type:border-b-0 scroll-mt-24 md:scroll-mt-28"
        >
          <header>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted mb-3">
              <time dateTime={u.date}>{formatDate(u.date)}</time>
              {u.nsfw && (
                <span className="font-sans text-[0.6rem] uppercase tracking-[0.08em] bg-ink text-mint border border-mint px-1.5 py-0.5">
                  {labels.ageGate.badge}
                </span>
              )}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl text-bone leading-[1.05] break-words">
              {u.title}
            </h3>
          </header>

          {u.image && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={u.image}
              alt={u.imageAlt || u.title}
              loading="lazy"
              decoding="async"
              className="block w-full border border-line"
            />
          )}

          {/* Renders nothing when the link isn't a usable web address. */}
          {u.video && (
            <VideoEmbed
              url={u.video}
              title={u.title}
              playLabel={text.play}
              openLabel={text.open}
            />
          )}

          {u.html && (
            <div className="update-body" dangerouslySetInnerHTML={{ __html: u.html }} />
          )}
        </article>
      ))}
    </div>
  );
}
