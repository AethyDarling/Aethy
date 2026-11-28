import type { Metadata } from "next";
import { getTikTokProfileUrl, getTikTokVideos, getVideos, getVideosPage } from "@/lib/content";
import SectionHeading from "@/components/SectionHeading";
import VideoList from "@/components/videos/VideoList";

// Browser-tab title and description, from content/pages/videos.yml.
export function generateMetadata(): Metadata {
  const { text } = getVideosPage();
  return {
    title: text.seoTitle || text.title,
    description: text.seoDescription || undefined,
  };
}

export default function VideosPage() {
  const page = getVideosPage();
  const { text } = page;

  // Channel links; one that is left "" in videos.yml stays off the page.
  const channels = [
    { url: page.youtubeUrl, label: text.youtubeLink },
    { url: page.twitchUrl, label: text.twitchLink },
    { url: page.tiktokUrl, label: text.tiktokLink },
  ].filter((c) => /^https?:\/\//i.test(c.url) && c.label);

  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={text.title}>
        {channels.length > 0 && (
          <div className="flex flex-col items-end gap-y-2 sm:flex-row sm:gap-x-7 shrink-0 mb-2">
            {channels.map((c) => (
              <a
                key={c.url}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="draw-link text-sm text-muted hover:text-bone transition-colors"
              >
                {c.label}
              </a>
            ))}
          </div>
        )}
      </SectionHeading>

      {text.intro && (
        <p className="text-muted leading-relaxed whitespace-pre-line max-w-2xl mb-12 sm:mb-16">
          {text.intro}
        </p>
      )}

      <VideoList
        videos={getVideos()}
        tiktoks={getTikTokVideos()}
        tiktokUrl={getTikTokProfileUrl()}
        text={text}
      />
    </div>
  );
}
