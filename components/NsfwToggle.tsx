"use client";

import { useNsfw } from "./NsfwContext";
import { useSite } from "@/components/SiteContext";

// The 18+ switch. Rendered only on pages that actually hold adult content,
// and only when some of it exists, so a visitor with no interest in it
// never sees the control at all.
export default function NsfwToggle({ show }: { show: boolean }) {
  const { showNsfw, setShowNsfw } = useNsfw();
  const { labels } = useSite();
  if (!show) return null;
  return (
    <button
      role="switch"
      aria-checked={showNsfw}
      aria-label={labels.accessibility.showAdult}
      onClick={() => setShowNsfw(!showNsfw)}
      className={`text-xs border px-2.5 py-1 transition-colors ${
        showNsfw
          ? "border-mint text-ink bg-mint"
          : "border-line text-muted hover:border-muted hover:text-bone"
      }`}
    >
      {showNsfw ? labels.ageGate.toggleOn : labels.ageGate.toggleOff}
    </button>
  );
}
