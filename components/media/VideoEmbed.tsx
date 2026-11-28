"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { parseVideoUrl, videoEmbedSrc, videoThumbnail, type ParsedVideo } from "@/lib/video";

// A pasted YouTube / Twitch / Vimeo / TikTok link as a click-to-play frame:
// 16:9, or an upright 9:16 for TikTok (kept to a phone's width and centred
// when the column is wider than that).
// Until the visitor presses play the frame is just a poster and a button:
// no player script, no iframe, no cookies. The iframe address is worked
// out at click time from the page's own hostname, because Twitch refuses
// to play unless its `parent` matches the site it is embedded on.
// Links from anywhere else render as a plain bordered row.
//
// `poster` is a picture from this site to show before the click, in place
// of the provider's own thumbnail. A caller that passes it (even as "",
// meaning "there is no picture") is expected to show the title itself, so
// the frame is then a plain panel with no title written across it.

const PROVIDER_LABEL: Record<Exclude<ParsedVideo["provider"], "link">, string> = {
  youtube: "YouTube",
  "twitch-video": "Twitch",
  "twitch-clip": "Twitch clip",
  "twitch-channel": "Twitch live",
  vimeo: "Vimeo",
  tiktok: "TikTok",
};

// The outline of the frame. Whole class names, so Tailwind can see them.
const FRAME_WIDE = "w-full aspect-video";
const FRAME_UPRIGHT = "w-full max-w-[20rem] mx-auto aspect-[9/16]";

export default function VideoEmbed({
  url,
  title,
  playLabel = "Play video",
  openLabel = "Open video",
  poster,
}: {
  url: string;
  title: string;
  playLabel?: string;
  openLabel?: string;
  poster?: string;
}) {
  const video = useMemo(() => parseVideoUrl(url), [url]);
  const ownPoster = poster !== undefined;
  const thumbnail = useMemo(
    () => (ownPoster ? poster || null : videoThumbnail(video)),
    [ownPoster, poster, video]
  );
  const frame = video.provider === "tiktok" ? FRAME_UPRIGHT : FRAME_WIDE;

  // The player that is running, remembered with the link it belongs to so
  // a changed `url` prop drops back to the poster on its own.
  const [player, setPlayer] = useState<{ url: string; src: string } | null>(null);
  const [posterFailed, setPosterFailed] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const src = player && player.url === url ? player.src : null;

  // The play button unmounts on click; hand keyboard focus to the player.
  useEffect(() => {
    if (src) iframeRef.current?.focus();
  }, [src]);

  if (video.provider === "link") {
    // Only ever link out to a plain web address.
    if (!/^https?:\/\//i.test(video.url)) return null;
    return (
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border border-line px-4 py-3">
        <p className="text-sm text-bone">{title}</p>
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="draw-link text-sm text-muted hover:text-bone transition-colors"
        >
          {openLabel}
        </a>
      </div>
    );
  }

  const play = () => {
    const next = videoEmbedSrc(video, window.location.hostname);
    if (next) {
      setPlayer({ url, src: next });
      return;
    }
    // No usable hostname (a page opened straight from disk): Twitch cannot
    // embed there, so open the video in its own tab instead.
    const raw = url.trim();
    const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, "")}`;
    window.open(href, "_blank", "noopener,noreferrer");
  };

  if (src) {
    return (
      <div className={`relative ${frame} border border-line bg-ink`}>
        <iframe
          ref={iframeRef}
          src={src}
          title={title}
          loading="lazy"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 w-full h-full"
        />
      </div>
    );
  }

  const showPoster = thumbnail !== null && posterFailed !== thumbnail;

  return (
    <button
      type="button"
      onClick={play}
      aria-label={`${playLabel}: ${title}`}
      className={`trace group relative block ${frame} overflow-hidden border border-line bg-surface text-left`}
    >
      {showPoster ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setPosterFailed(thumbnail)}
            className="trace-img absolute inset-0 w-full h-full object-cover select-none"
          />
        </>
      ) : ownPoster ? null : (
        <span className="absolute inset-0 flex items-end p-4 sm:p-6">
          <span className="font-display text-xl sm:text-2xl text-bone max-w-[80%]">
            {title}
          </span>
        </span>
      )}

      {/* Where the video comes from, top-left, like a plate number. */}
      <span className="absolute top-3 left-3 font-sans text-[0.6rem] uppercase tracking-[0.08em] text-muted bg-ink/80 px-2 py-1">
        {PROVIDER_LABEL[video.provider]}
      </span>

      {/* Play control: a flat bordered square, inverts on hover. */}
      <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
        <span className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center border border-bone bg-ink text-bone transition-colors group-hover:bg-bone group-hover:text-ink group-focus-visible:bg-bone group-focus-visible:text-ink">
          <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      </span>
    </button>
  );
}
