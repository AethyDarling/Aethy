import type { Metadata } from "next";
import { getUpdates, getUpdatesPage } from "@/lib/content";
import SectionHeading from "@/components/SectionHeading";
import UpdateFeed from "@/components/updates/UpdateFeed";

// Browser-tab title and description, from content/pages/updates.yml.
// No update image is ever used as a link-preview picture: an update can be
// flagged 18+, and previews are shown to everyone.
export function generateMetadata(): Metadata {
  const { text } = getUpdatesPage();
  return {
    title: text.seoTitle || text.title,
    description: text.seoDescription || undefined,
  };
}

export default function UpdatesPage() {
  const { text } = getUpdatesPage();

  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={text.title} />

      {text.intro && (
        <p className="text-muted leading-relaxed whitespace-pre-line max-w-2xl mb-12 sm:mb-16">
          {text.intro}
        </p>
      )}

      <UpdateFeed updates={getUpdates()} text={text} />
    </div>
  );
}
