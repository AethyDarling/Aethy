import { contactLink } from "@/lib/contact";
import Link from "next/link";
import {
  getCharacters,
  getCommissions,
  getGallery,
  getHome,
  getLabels,
  getProcess,
  getSite,
} from "@/lib/content";
import { fill } from "@/lib/text";
import Hero from "@/components/hero/Hero";

// The homepage: identity, then the work, then process stages, a character,
// credits, and contact. Everything here is SFW-only and only
// files that actually exist render (the content loader skips missing images).
// The wording comes from the `text:` block of content/pages/home.yml.

type HomePiece = { src: string; file: string; alt: string };

// The file's own name, e.g. "my-piece.webp" from "/art/gallery/my-piece.webp".
function fileName(image: string): string {
  return image.split("/").pop() ?? image;
}

function collectWork(): HomePiece[] {
  const artworkAlt = fill(getLabels().accessibility.artworkAlt, {
    artist: getSite().artistName,
  });
  const curated: HomePiece[] = getHome()
    .featured.filter((f) => !f.nsfw)
    .map((f) => ({
      src: f.image,
      file: fileName(f.image),
      alt: f.title || artworkAlt,
    }));

  // When the curated strip is thin, backfill with the newest SFW gallery
  // pieces so the homepage always leads with as much work as exists.
  if (curated.length >= 6) return curated.slice(0, 9);
  // getGallery() is already sorted newest first.
  const fallback: HomePiece[] = getGallery()
    .filter((p) => !p.nsfw)
    .map((p) => ({
      src: p.image,
      file: fileName(p.image),
      alt: p.title || artworkAlt,
    }))
    .filter((p) => !curated.some((c) => c.file === p.file));
  return [...curated, ...fallback].slice(0, 9);
}

// The first process series' stages, shown side by side.
function collectPlates(): { src: string; name: string }[] {
  const series = getProcess().find((s) => !s.nsfw);
  if (!series) return [];
  return series.stages.slice(0, 5).map((s) => ({ src: s.image, name: s.name }));
}

// The first SFW character with a viewable SFW image.
function collectSpecimen() {
  for (const c of getCharacters()) {
    if (c.nsfw) continue;
    const img =
      c.images.find((i) => i.image === c.thumbnail && !i.nsfw) ??
      c.images.find((i) => !i.nsfw);
    if (!img) continue;
    return {
      href: `/characters/${c.slug}/`,
      src: img.image,
      alt: img.label ? `${c.name}, ${img.label}` : c.name,
      name: c.name,
      species: c.species || null,
      lore: c.description.split("\n\n")[0] || null,
    };
  }
  return null;
}

const sectionLink =
  "draw-link text-sm text-muted hover:text-bone shrink-0";

function SectionRow({ title, href, linkText }: { title: string; href: string; linkText: string }) {
  return (
    <div className="flex items-baseline justify-between gap-6 pb-4 border-b border-line mb-8">
      <h2 className="font-display text-2xl sm:text-3xl text-bone">{title}</h2>
      <Link href={href} className={sectionLink}>
        {linkText}
      </Link>
    </div>
  );
}

export default function HomePage() {
  const work = collectWork();
  const plates = collectPlates();
  const specimen = collectSpecimen();
  const site = getSite();
  const t = getHome().text;
  const commissions = getCommissions();
  const open = commissions.commissionsOpen;
  const contact = contactLink(site, t.contact.emailSubject, commissions.text.discordServerLink);

  return (
    <>
      <Hero />

      <section className="container-page pt-16 sm:pt-20" aria-label={t.selectedWork.title}>
        <SectionRow
          title={t.selectedWork.title}
          href="/gallery/"
          linkText={t.selectedWork.link}
        />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {work.length > 0
            ? work.map((piece, i) => (
                <Link key={piece.src} href="/gallery/" className="group block">
                  <span className="trace block border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={piece.src}
                      alt={piece.alt}
                      loading={i < 3 ? "eager" : "lazy"}
                      className="trace-img w-full aspect-[4/5] object-cover"
                    />
                  </span>
                </Link>
              ))
            : [1, 2, 3].map((i) => (
                <div key={i} className="art-slot aspect-[4/5]">
                  <p>
                    work slot {i}
                    <br />
                    <span className="normal-case tracking-normal">
                      drop images in /public/art/featured/ (or the gallery)
                      and list them in content/pages/home.yml / content/gallery/*.yml
                    </span>
                  </p>
                </div>
              ))}
        </div>
      </section>

      {plates.length > 0 && (
        <section className="container-page pt-24 sm:pt-32" aria-label={t.process.title}>
          <SectionRow title={t.process.title} href="/process/" linkText={t.process.link} />
          <Link
            href="/process/"
            className="group grid grid-cols-2 sm:grid-cols-5 gap-4 lg:gap-6"
            aria-label={t.process.openLabel}
          >
            {plates.map((s, i) => (
              <span key={s.src} className="block">
                <span className="trace block border border-line bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={s.src}
                    alt={fill(t.process.stageAlt, { name: s.name })}
                    loading="lazy"
                    decoding="async"
                    className="trace-img w-full aspect-square object-cover object-[70%_30%]"
                  />
                </span>
                <span className="block pt-3 text-sm text-muted group-hover:text-bone transition-colors">
                  {i + 1}. {s.name}
                </span>
              </span>
            ))}
          </Link>
        </section>
      )}

      {specimen && (
        <section className="container-page pt-24 sm:pt-32" aria-label={t.characters.title}>
          <SectionRow
            title={t.characters.title}
            href="/characters/"
            linkText={t.characters.link}
          />
          <Link
            href={specimen.href}
            className="group grid md:grid-cols-[2fr_3fr] gap-8 lg:gap-14 items-center"
          >
            <span className="trace block border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={specimen.src}
                alt={specimen.alt}
                loading="lazy"
                decoding="async"
                className="trace-img w-full aspect-[4/5] object-cover"
              />
            </span>
            <span className="block">
              <span className="font-display text-4xl sm:text-5xl text-bone leading-none block">
                {specimen.name}
              </span>
              {specimen.species && (
                <span className="text-sm text-muted block mt-3">{specimen.species}</span>
              )}
              {specimen.lore && (
                <span className="text-muted text-sm leading-relaxed block mt-6 max-w-md">
                  {specimen.lore}
                </span>
              )}
              <span className="draw-link inline-block text-sm text-muted group-hover:text-bone transition-colors mt-8">
                {t.characters.open}
              </span>
            </span>
          </Link>
        </section>
      )}

      {site.credits.length > 0 && (
        <section className="container-page pt-24 sm:pt-32" aria-label={t.credits.title}>
          <h2 className="font-display text-2xl sm:text-3xl text-bone pb-4 border-b border-line">
            {t.credits.title}
          </h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10">
            {site.credits.map((credit) => (
              <li key={credit} className="py-4 border-b border-line text-sm text-bone">
                {credit}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="container-page pt-24 sm:pt-32" aria-label={t.contact.label}>
        <div className="border-t border-line pt-10 sm:pt-14 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-6">
          <div>
            <p className="text-sm text-muted mb-3">
              {open ? t.contact.open : t.contact.closed}
            </p>
            {contact && (
              <a
                href={contact.href}
                target={contact.target}
                rel={contact.rel}
                className="draw-link font-display text-2xl sm:text-4xl text-bone"
              >
                {contact.label}
              </a>
            )}
          </div>
          <Link href="/commissions/" className={sectionLink}>
            {open ? t.contact.linkOpen : t.contact.linkClosed}
          </Link>
        </div>
      </section>
    </>
  );
}
