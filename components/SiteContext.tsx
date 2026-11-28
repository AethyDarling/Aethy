"use client";

import { createContext, useContext } from "react";
import type { SiteContextValue } from "@/lib/content";

// Site-wide settings for client components: your name and email, the theme,
// the shared labels, the menu, and whether commissions are open. The values
// are read from /content at build time in app/layout.tsx and handed down
// here, because client components can't read files themselves.
//
//   const { site, labels, theme, nav, commissionsOpen } = useSite();

const Ctx = createContext<SiteContextValue | null>(null);

export function SiteProvider({
  value,
  children,
}: {
  value: SiteContextValue;
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSite(): SiteContextValue {
  const value = useContext(Ctx);
  if (!value) throw new Error("useSite() was used outside <SiteProvider>.");
  return value;
}
