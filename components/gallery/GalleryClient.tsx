"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import type { GalleryPiece, GallerySeries } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { fill } from "@/lib/text";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";
import Lightbox from "./Lightbox";
import NsfwToggle from "@/components/NsfwToggle";

// The gallery: tag and series filtering with animated transitions, masonry
// columns, and a lightbox. NSFW pieces are filtered out of the data BEFORE
// render unless the visitor has confirmed 18+; their thumbnails never
// mount, so nothing adult is fetched or preloaded ahead of consent.

type Filter = { kind: "all" } | { kind: "tag"; value: string } | { kind: "series"; value: string };

export default function GalleryClient({
  pieces,
  series,
  text,
  firstTag,
  lastTag,
}: {
  pieces: GalleryPiece[];
  series: GallerySeries[];
  text: PageText["gallery"];
  /** The tag listed first in the filter row ("" for none); set in content/pages/gallery.yml. */
  firstTag: string;
  /** The tag listed last in the filter row ("" for none). */
  lastTag: string;
}) {
  const { showNsfw } = useNsfw();
  const { site, labels } = useSite();
  const artworkAlt = fill(labels.accessibility.artworkAlt, { artist: site.artistName });
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const visible = useMemo(() => {
    const safe = pieces
      .filter((p) => showNsfw || !p.nsfw)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    if (filter.kind === "tag") return safe.filter((p) => p.tags.includes(filter.value));
    if (filter.kind === "series") {
      // A series reads oldest-first, the way the design developed.
      return safe.filter((p) => p.series === filter.value).reverse();
    }
    return safe;
  }, [pieces, showNsfw, filter]);

  const tags = useMemo(() => {
    const t = new Set<string>();
    for (const p of pieces) {
      if (!showNsfw && p.nsfw) continue;
      p.tags.forEach((x) => t.add(x));
    }
    // firstTag leads the row (the signature category) and lastTag closes it;
    // both are set in content/pages/gallery.yml. The rest go alphabetically.
    return Array.from(t).sort((a, b) => {
      if (a === firstTag) return -1;
      if (b === firstTag) return 1;
      if (a === lastTag) return 1;
      if (b === lastTag) return -1;
      return a.localeCompare(b);
    });
  }, [pieces, showNsfw, firstTag, lastTag]);

  // Only series that have at least one viewable piece appear as tabs.
  const visibleSeries = useMemo(
    () =>
      series.filter((s) =>
        pieces.some((p) => p.series === s.id && (showNsfw || !p.nsfw))
      ),
    [series, pieces, showNsfw]
  );
  const activeSeries =
    filter.kind === "series" ? visibleSeries.find((s) => s.id === filter.value) : undefined;

  if (pieces.length === 0) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="art-slot aspect-[4/5]">
            <p>
              artwork slot, 1600×2000
              <br />
              <span className="normal-case tracking-normal">
                drop images in /public/art/gallery/ and add a .yml file per
                piece in content/gallery/
              </span>
            </p>
          </div>
        ))}
      </div>
    );
  }

  const hasAdult = pieces.some((p) => p.nsfw);

  const tabClass = (active: boolean) =>
    `text-sm capitalize pb-1 border-b transition-colors ${
      active ? "border-bone text-bone" : "border-transparent text-muted hover:text-bone"
    }`;

  return (
    <>
      {/* Filter rows; plain tracked-caps text, underline marks the active one. */}
      <div className="mb-12 space-y-4">
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3" role="toolbar" aria-label={text.accessibility.filterByCategory}>
          <button
            onClick={() => setFilter({ kind: "all" })}
            aria-pressed={filter.kind === "all"}
            className={tabClass(filter.kind === "all")}
          >
            {text.all}
          </button>
          {tags.map((tag) => {
            const active = filter.kind === "tag" && filter.value === tag;
            // Tags are written lowercase and capitalised by CSS; "wip" is an
            // abbreviation, so it alone is shown in full capitals.
            return (
              <button
                key={tag}
                onClick={() => setFilter({ kind: "tag", value: tag })}
                aria-pressed={active}
                className={tabClass(active)}
              >
                {tag === "wip" ? "WIP" : tag}
              </button>
            );
          })}
          <span className="ml-auto"><NsfwToggle show={hasAdult} /></span>
        </div>
        {visibleSeries.length > 0 && (
          <div className="flex flex-wrap items-baseline gap-x-7 gap-y-3" role="toolbar" aria-label={text.accessibility.filterBySeries}>
            <span className="text-sm text-muted/70">{text.series}</span>
            {visibleSeries.map((s) => {
              const active = filter.kind === "series" && filter.value === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setFilter({ kind: "series", value: s.id })}
                  aria-pressed={active}
                  className={tabClass(active)}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* A selected series shows its intent and a door to its own page. */}
      {activeSeries && (
        <div className="mb-10 max-w-2xl">
          <p className="text-muted text-sm leading-relaxed">{activeSeries.intro}</p>
          <Link
            href={`/series/${activeSeries.id}/`}
            className="draw-link inline-block text-sm text-muted hover:text-bone mt-4"
          >
            {text.openSeries}</Link>
        </div>
      )}

      {/* Masonry columns */}
      <motion.div layout className="columns-1 sm:columns-2 lg:columns-3 gap-6">
        <AnimatePresence mode="popLayout">
          {visible.map((p, i) => (
            <motion.figure
              layout
              key={p.slug}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="mb-10 break-inside-avoid"
            >
              <button
                onClick={() => setLightboxIndex(i)}
                className="block w-full text-left group"
                aria-label={labels.accessibility.openArtwork}
              >
                <span className="trace relative block border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.image}
                    alt={p.title || artworkAlt}
                    loading="lazy"
                    decoding="async"
                    className="trace-img w-full block"
                  />
                  {p.nsfw && (
                    <span className="absolute top-2 right-2 font-sans text-[0.6rem] uppercase tracking-[0.08em] bg-ink text-mint border border-mint px-1.5 py-0.5">
                      {labels.ageGate.badge}
                    </span>
                  )}
                </span>
                {/* Pieces are untitled; the only caption is a credit line, when one exists. */}
                {p.credit && (
                  <figcaption className="pt-3">
                    <span className="block text-sm text-muted">
                      {p.credit}
                    </span>
                  </figcaption>
                )}
              </button>
            </motion.figure>
          ))}
        </AnimatePresence>
      </motion.div>

      {visible.length === 0 && (
        <p className="text-muted text-sm py-16 text-center">
          {text.empty}
        </p>
      )}

      <Lightbox
        pieces={visible}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={setLightboxIndex}
        text={text}
      />
    </>
  );
}
