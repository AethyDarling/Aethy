import type { Metadata } from "next";
import { Cormorant, Source_Sans_3 } from "next/font/google";
import { getSite, getSiteContext, getTheme } from "@/lib/content";
import { SiteProvider } from "@/components/SiteContext";
import { NsfwProvider } from "@/components/NsfwContext";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import "./globals.css";

// Display: Cormorant, a high-contrast garalde; weight and tracking are
// layered on by the .font-display rule in globals.css. Body: Source Sans 3,
// a neutral humanist sans. Two families, no more.
const display = Cormorant({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
});
const sans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

// Browser-tab titles and link previews, from content/site.yml.
export function generateMetadata(): Metadata {
  const site = getSite();
  const ogImages = site.shareImage ? [{ url: site.shareImage }] : [];
  return {
    metadataBase: new URL(site.siteUrl),
    title: {
      default: site.browserTitle,
      template: `%s | ${site.artistName}`,
    },
    description: site.tagline,
    openGraph: {
      siteName: site.siteName,
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: site.shareImage ? "summary_large_image" : "summary",
      images: ogImages,
    },
  };
}

// The palette lives in content/theme.yml; it's injected here as CSS variables
// so Tailwind classes and hand-written CSS both read from the same source.
//
// Each color is injected twice: `--c-x` as the plain hex (used by the
// hand-written rules in globals.css) and `--c-x-rgb` as "R G B" channels,
// which is what Tailwind needs for opacity modifiers like bg-ink/95 to
// resolve to a real color instead of silently becoming transparent.
function channels(hex: string): string {
  const h = hex.trim().replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return "0 0 0";
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function paletteVars(): React.CSSProperties {
  return Object.fromEntries(
    Object.entries(getTheme().colors).flatMap(([name, hex]) => [
      [`--c-${name}`, hex],
      [`--c-${name}-rgb`, channels(hex)],
    ])
  ) as React.CSSProperties;
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      style={paletteVars()}
      className={`${display.variable} ${sans.variable}`}
    >
      <body className="font-sans min-h-dvh flex flex-col">
        <SiteProvider value={getSiteContext()}>
          <NsfwProvider>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
          </NsfwProvider>
        </SiteProvider>
      </body>
    </html>
  );
}
