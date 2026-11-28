import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCharacters, getCharactersPage, getSite } from "@/lib/content";
import { fill } from "@/lib/text";
import CharacterDetail from "@/components/characters/CharacterDetail";

export function generateStaticParams() {
  return getCharacters().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const c = getCharacters().find((x) => x.slug === slug);
  if (!c) return {};
  const { text } = getCharactersPage();
  // NSFW-flagged characters get no descriptive metadata beyond the name,
  // and never an image.
  return {
    title: c.name,
    description: fill(c.nsfw ? text.seoCharacterAdult : text.seoCharacter, {
      name: c.name,
      artist: getSite().artistName,
    }),
  };
}

export default async function CharacterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const character = getCharacters().find((x) => x.slug === slug);
  if (!character) notFound();
  const { text } = getCharactersPage();

  return (
    <div className="container-page pt-16 sm:pt-24">
      <Link
        href="/characters/"
        className="draw-link text-sm text-muted hover:text-bone"
      >
        {text.backToList}
      </Link>
      <CharacterDetail character={character} text={text} />
    </div>
  );
}
