"use client";

import type { TikTokVideo } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { formatDate } from "@/lib/text";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";
import VideoEmbed from "@/components/media/VideoEmbed";

// The TikTok section of the videos page: the newest TikToks the automatic
// sync brought over (content/tiktok/videos.json), newest first, as a grid
// of upright tiles. Each tile is the video's cover with a play button;
// pressing it swaps TikTok's own player in, in place. Until then nothing
// is loaded from TikTok at all: the covers are copies kept on this site.
//
// A TikTok flagged nsfw is filtered out of the data BEFORE render unless
// the visitor has confirmed 18+: no cover, no caption, no link, no player.
// The 18+ switch itself belongs to the page (VideoList), not this section.

/** Only ever link out to a plain web address. */
function webAddress(url: string): string | undefined {
  const clean = url.trim();
  return /^https?:\/\//i.test(clean) ? clean : undefined;
}

export default function TikTokGrid({
  videos,
  profileUrl,
  text,
}: {
  videos: TikTokVideo[];
  profileUrl: string;
  text: PageText["videos"];
}) {
  const { showNsfw } = useNsfw();
  const { labels } = useSite();

  const visible = videos.filter((v) => showNsfw || !v.nsfw);
  if (visible.length === 0) return null;

  const profileHref = text.tiktokLink ? webAddress(profileUrl) : undefined;

  return (
    <section
      aria-labelledby={text.tiktokTitle ? "tiktok-title" : undefined}
      className="mb-20 sm:mb-28 last:mb-0"
    >
      {(text.tiktokTitle || profileHref) && (
        <div className="flex items-end justify-between gap-6 pb-4 mb-8 border-b border-line">
          {text.tiktokTitle && (
            <h3 id="tiktok-title" className="font-display text-2xl sm:text-3xl text-bone">
              {text.tiktokTitle}
            </h3>
          )}
          {profileHref && (
            <a
              href={profileHref}
              target="_blank"
              rel="noopener noreferrer"
              className="draw-link shrink-0 ml-auto mb-1 text-sm text-muted hover:text-bone transition-colors"
            >
              {text.tiktokLink}
            </a>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 sm:gap-x-6 gap-y-10 items-start">
        {visible.map((v) => {
          const day = v.publishedAt.slice(0, 10);
          const href = webAddress(v.url);
          // The player only needs the video's number, so the tile still
          // plays when the saved link is in a form the site can't read.
          const playUrl = /^\d+$/.test(v.id) ? `https://www.tiktok.com/player/v1/${v.id}` : v.url;
          return (
            <article key={v.id} className="min-w-0">
              {/* A missing cover is passed as "": a plain panel with the play button. */}
              <VideoEmbed
                url={playUrl}
                title={v.caption || `${text.tiktokTitle} ${formatDate(day)}`.trim()}
                poster={v.cover}
                playLabel={text.play}
                openLabel={text.open}
              />
              {v.caption && (
                <p
                  title={v.caption}
                  className="text-muted text-sm leading-relaxed break-words line-clamp-2 mt-3"
                >
                  {v.caption}
                </p>
              )}
              <p
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted ${
                  v.caption ? "mt-1.5" : "mt-3"
                }`}
              >
                <time dateTime={v.publishedAt}>{formatDate(day)}</time>
                {v.nsfw && (
                  <span className="font-sans text-[0.6rem] uppercase tracking-[0.08em] bg-ink text-mint border border-mint px-1.5 py-0.5">
                    {labels.ageGate.badge}
                  </span>
                )}
              </p>
              {href && text.watchOnTiktok && (
                <p className="mt-2">
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="draw-link inline-block text-sm text-muted hover:text-bone transition-colors"
                  >
                    {text.watchOnTiktok}
                  </a>
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
