import type { Metadata } from "next";
import { getPatreonPage, getPatreonPosts } from "@/lib/content";
import SectionHeading from "@/components/SectionHeading";
import PatreonPosts from "@/components/patreon/PatreonPosts";

// Browser-tab title and description, from content/pages/patreon.yml.
// No post image is ever used as a link-preview picture: a post can be
// flagged 18+, and previews are shown to everyone.
export function generateMetadata(): Metadata {
  const { text } = getPatreonPage();
  return {
    title: text.seoTitle || text.title,
    description: text.seoDescription || undefined,
  };
}

export default function PatreonPage() {
  const { patreonUrl, text } = getPatreonPage();

  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={text.title} />

      {text.intro && (
        <p className="text-muted leading-relaxed whitespace-pre-line max-w-2xl mb-10 sm:mb-12">
          {text.intro}
        </p>
      )}

      <PatreonPosts posts={getPatreonPosts()} patreonUrl={patreonUrl} text={text} />
    </div>
  );
}
