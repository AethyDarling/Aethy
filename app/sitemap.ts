import type { MetadataRoute } from "next";
import { getCharacters, getNav, getSeries, getSite } from "@/lib/content";

export const dynamic = "force-static";

// The pages in the menu (so Videos / Updates / Patreon are only listed once
// they have something in them), plus every character and series page.
// NSFW-flagged characters are excluded; their pages exist but are not
// advertised to crawlers. Gallery images live behind the gallery page and
// are never listed individually.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSite().siteUrl.replace(/\/$/, "");
  const now = new Date();
  const staticPages = ["/", ...getNav().map((item) => item.href)].map((href) => ({
    url: `${base}${href}`,
    lastModified: now,
  }));
  const characterPages = getCharacters()
    .filter((c) => !c.nsfw)
    .map((c) => ({
      url: `${base}/characters/${c.slug}/`,
      lastModified: now,
    }));
  const seriesPages = getSeries().map((s) => ({
    url: `${base}/series/${s.id}/`,
    lastModified: now,
  }));
  return [...staticPages, ...characterPages, ...seriesPages];
}
