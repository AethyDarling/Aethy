"use client";

import { useState } from "react";
import type { Character } from "@/lib/content/schema";
import type { PageText } from "@/lib/content/defaults";
import { fill } from "@/lib/text";
import { useNsfw } from "@/components/NsfwContext";
import { useSite } from "@/components/SiteContext";
import Reveal from "@/components/Reveal";

// One character's page. If the character itself is 18+ and the gate is off,
// nothing but a notice renders; no images mount, nothing preloads.
// Individual 18+ images inside a SFW character behave the same way.
export default function CharacterDetail({
  character,
  text,
}: {
  character: Character;
  text: PageText["characters"];
}) {
  const { showNsfw, setShowNsfw } = useNsfw();
  const { labels } = useSite();
  const c = character;
  const [active, setActive] = useState(0);

  if (c.nsfw && !showNsfw) {
    return (
      <div className="border border-line p-10 mt-10 text-center max-w-xl mx-auto">
        <p className="text-sm text-mint mb-4">{text.lockedTitle}</p>
        <p className="text-muted text-sm leading-relaxed mb-6">
          {text.lockedBody}
        </p>
        <button
          onClick={() => setShowNsfw(true)}
          className="border border-mint text-mint text-sm px-5 py-3 hover:bg-mint hover:text-ink transition-colors"
        >
          {text.lockedButton}
        </button>
      </div>
    );
  }

  const images = c.images.filter((img) => showNsfw || !img.nsfw);
  const current = images[Math.min(active, Math.max(images.length - 1, 0))];
  // An empty description simply shows nothing.
  const lore = c.description.split("\n\n").filter((para) => para.trim());

  return (
    <div className="grid lg:grid-cols-[7fr_4fr] gap-12 lg:gap-16 mt-10">
      {/* Image viewer */}
      <div>
        {current ? (
          <div className="relative border border-line bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.image}
              alt={current.label ? `${c.name}, ${current.label}` : c.name}
              className="w-full object-contain max-h-[75vh]"
            />
            {current.nsfw && (
              <span className="absolute top-2 right-2 font-sans text-[0.6rem] uppercase bg-ink text-mint border border-mint px-1.5 py-0.5">
                {labels.ageGate.badge}
              </span>
            )}
            <p className="px-4 py-2.5 border-t border-line text-xs text-muted">
              {fill(text.counter, {
                n: Math.min(active, Math.max(images.length - 1, 0)) + 1,
                total: images.length,
              })}
            </p>
          </div>
        ) : (
          <div className="art-slot aspect-[4/5]">
            <p>no viewable images for this character</p>
          </div>
        )}

        {images.length > 1 && (
          <div className="grid grid-cols-5 gap-2 mt-3">
            {images.map((img, i) => (
              <button
                key={img.image}
                onClick={() => setActive(i)}
                aria-label={fill(text.accessibility.viewPlate, { n: i + 1 })}
                aria-current={i === active}
                className={`relative border transition-colors ${
                  i === active ? "border-bone" : "border-line hover:border-muted"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-full aspect-square object-cover"
                />
                {img.nsfw && (
                  <span className="absolute top-0.5 right-0.5 font-sans text-[0.5rem] uppercase bg-ink text-mint px-0.5">
                    {labels.ageGate.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Name, species, lore */}
      <Reveal>
        <div className="lg:sticky lg:top-28">
                    <h1 className="font-display text-5xl sm:text-6xl text-bone leading-[0.95]">
            {c.name}
          </h1>
          {c.species && (
            <p className="text-sm text-muted mt-3">
              {c.species}
            </p>
          )}
          <div className="rule-ticks my-6" aria-hidden />
          {lore.length > 0 && (
            <div className="text-muted text-sm leading-relaxed space-y-4">
              {lore.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          )}
        </div>
      </Reveal>
    </div>
  );
}
