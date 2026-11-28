import type { Metadata } from "next";
import { getCharacters, getCharactersPage } from "@/lib/content";
import SectionHeading from "@/components/SectionHeading";
import CharacterIndex from "@/components/characters/CharacterIndex";

export function generateMetadata(): Metadata {
  const { text } = getCharactersPage();
  return {
    title: text.seoTitle,
    description: text.seoDescription,
  };
}

export default function CharactersPage() {
  const { text } = getCharactersPage();
  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={text.title} />
      <CharacterIndex characters={getCharacters()} text={text} />
    </div>
  );
}
