import type { Metadata } from "next";
import { getGallery, getGalleryPage, getSeries } from "@/lib/content";
import SectionHeading from "@/components/SectionHeading";
import GalleryClient from "@/components/gallery/GalleryClient";

export function generateMetadata(): Metadata {
  const { text } = getGalleryPage();
  return {
    title: text.seoTitle,
    description: text.seoDescription,
  };
}

export default function GalleryPage() {
  const { firstTag, lastTag, text } = getGalleryPage();
  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={text.title} />
      <GalleryClient
        pieces={getGallery()}
        series={getSeries()}
        text={text}
        firstTag={firstTag}
        lastTag={lastTag}
      />
    </div>
  );
}
