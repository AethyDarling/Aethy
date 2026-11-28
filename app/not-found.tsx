import Link from "next/link";
import { getLabels } from "@/lib/content";

export default function NotFound() {
  // Wording from content/labels.yml (notFound).
  const text = getLabels().notFound;
  return (
    <div className="container-page py-32 sm:py-40 text-center">
      <p className="text-sm text-muted mb-6">{text.code}</p>
      <h1 className="font-display text-6xl sm:text-8xl text-bone leading-[0.95]">
        {text.title}
      </h1>
      <p className="text-muted text-sm mt-6 mb-12 max-w-md mx-auto leading-relaxed">
        {text.body}
      </p>
      <Link
        href="/"
        className="inline-block border border-bone text-bone text-sm px-6 py-3 hover:bg-bone hover:text-ink transition-colors"
      >
        {text.button}
      </Link>
    </div>
  );
}
