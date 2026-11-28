"use client";

import type { TikTokVideo, Video } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { formatDate } from "@/lib/text";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";
import NsfwToggle from "@/components/NsfwToggle";
import VideoEmbed from "@/components/media/VideoEmbed";
import TikTokGrid from "@/components/videos/TikTokGrid";

// The videos page: stream recordings first, then everything else, each as
// a grid of click-to-play cards, then the synced TikToks as their own
// section (TikTokGrid). A video flagged nsfw is filtered out of
// the data BEFORE render unless the visitor has confirmed 18+, so neither
// its poster, its title, nor its player ever mounts ahead of consent.
// The one 18+ switch here covers the whole page, TikToks included.
export default function VideoList({
  videos,
  tiktoks = [],
  tiktokUrl = "",
  text,
}: {
  videos: Video[];
  tiktoks?: TikTokVideo[];
  tiktokUrl?: string;
  text: PageText["videos"];
}) {
  const { showNsfw } = useNsfw();
  const { labels } = useSite();

  const visible = videos.filter((v) => showNsfw || !v.nsfw);
  const hasAdult = videos.some((v) => v.nsfw) || tiktoks.some((v) => v.nsfw);
  const tiktoksShown = tiktoks.some((v) => showNsfw || !v.nsfw);

  // A section with nothing viewable in it is left off the page.
  const sections = [
    {
      id: "streams",
      title: text.streamsTitle,
      items: visible.filter((v) => v.kind === "stream"),
    },
    {
      id: "videos",
      title: text.videosTitle,
      items: visible.filter((v) => v.kind !== "stream"),
    },
  ].filter((s) => s.items.length > 0);

  return (
    <>
      {hasAdult && (
        <div className="flex justify-end mb-6">
          <NsfwToggle show={hasAdult} />
        </div>
      )}

      {sections.length === 0 && !tiktoksShown && (
        <div className="border border-line p-10 text-center">
          <p className="text-muted text-sm">{text.empty}</p>
        </div>
      )}

      {sections.map((section) => (
        <section
          key={section.id}
          aria-labelledby={section.title ? `${section.id}-title` : undefined}
          className="mb-20 sm:mb-28 last:mb-0"
        >
          {section.title && (
            <h3
              id={`${section.id}-title`}
              className="font-display text-2xl sm:text-3xl text-bone pb-4 mb-8 border-b border-line"
            >
              {section.title}
            </h3>
          )}

          <div className="grid md:grid-cols-2 gap-x-6 gap-y-12">
            {section.items.map((v) => (
              <article key={v.slug} className="min-w-0">
                <VideoEmbed
                  url={v.url}
                  title={v.title}
                  playLabel={text.play}
                  openLabel={text.open}
                />
                <h4 className="font-display text-xl sm:text-2xl text-bone leading-snug break-words pt-4">
                  {v.title}
                </h4>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted mt-1.5">
                  <time dateTime={v.date}>{formatDate(v.date)}</time>
                  {v.nsfw && (
                    <span className="font-sans text-[0.6rem] uppercase tracking-[0.08em] bg-ink text-mint border border-mint px-1.5 py-0.5">
                      {labels.ageGate.badge}
                    </span>
                  )}
                </p>
                {v.description && (
                  <p className="text-muted text-sm leading-relaxed whitespace-pre-line break-words mt-3">
                    {v.description}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}

      <TikTokGrid videos={tiktoks} profileUrl={tiktokUrl} text={text} />
    </>
  );
}
