import type { Metadata } from "next";
import Link from "next/link";
import { getProcess, getProcessPage } from "@/lib/content";
import SectionHeading from "@/components/SectionHeading";
import Reveal from "@/components/Reveal";
import ProcessViewer from "@/components/process/ProcessViewer";

export function generateMetadata(): Metadata {
  const { text } = getProcessPage();
  return {
    title: text.seoTitle,
    description: text.seoDescription,
  };
}

export default function ProcessPage() {
  const { text, autoplayMs } = getProcessPage();
  const process = getProcess();
  return (
    <div className="max-w-6xl mx-auto px-6 md:px-10 pt-16 sm:pt-24">
      <SectionHeading title={text.title}>
        <Link
          href="/gallery/"
          className="draw-link text-sm text-muted hover:text-bone shrink-0 mb-2"
        >
          {text.galleryLink}
        </Link>
      </SectionHeading>

      {process.length > 0 ? (
        process.map((series, i) => (
          <Reveal key={series.id} delay={i * 0.05}>
            <ProcessViewer series={series} text={text} autoplayMs={autoplayMs} />
          </Reveal>
        ))
      ) : (
        <div className="art-slot aspect-[16/9]">
          <p>
            no process series yet
            <br />
            <span className="normal-case tracking-normal">
              add stage images and a file listing them in content/process/
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
