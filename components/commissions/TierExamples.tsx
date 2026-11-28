"use client";

import type { CommissionExample } from "@/lib/content/schema";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";

// Example thumbnails for one tier. NSFW examples are excluded from the
// DOM entirely until the visitor confirms 18+, then shown with a marker.
export default function TierExamples({
  examples,
  alt,
}: {
  examples: CommissionExample[];
  /** Screen-reader description shared by this tier's examples (already filled in by the page). */
  alt: string;
}) {
  const { showNsfw } = useNsfw();
  const { labels } = useSite();
  const visible = examples.filter((e) => showNsfw || !e.nsfw);
  if (visible.length === 0) return null;
  return (
    <div className="mt-auto grid grid-cols-3 gap-2">
      {visible.map((e) => (
        <span key={e.image} className="relative block border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={e.image}
            alt={alt}
            loading="lazy"
            decoding="async"
            className="w-full aspect-square object-cover"
          />
          {e.nsfw && (
            <span className="absolute top-1 right-1 font-sans text-[0.55rem] uppercase bg-ink text-mint border border-mint px-1">
              {labels.ageGate.badge}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
