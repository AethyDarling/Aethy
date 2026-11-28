"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useSite } from "@/components/SiteContext";

// The menu entries, their order and their labels come from content/labels.yml.

export default function Header() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { site, labels, nav, commissionsOpen: open } = useSite();
  const status = open ? labels.header.commissionsOpen : labels.header.commissionsClosed;
  // A long menu needs more room: it stays behind the menu button until the
  // screen is wide enough to show every entry on one line.
  const long = nav.length > 6;

  return (
    <header className="sticky top-0 z-50 bg-ink border-b border-line">
      <div className="container-page h-16 md:h-20 flex items-center gap-6">
        <Link
          href="/"
          className="font-display text-xl tracking-[0.2em] text-bone shrink-0"
          onClick={() => setMenuOpen(false)}
        >
          {site.logoText}
        </Link>

        <Link
          href="/commissions/"
          className={`hidden ${long ? "xl:inline-block" : "lg:inline-block"} text-sm text-muted hover:text-bone transition-colors`}
        >
          {status}
        </Link>

        <nav
          className={`hidden ${long ? "lg:flex gap-6 xl:gap-8" : "md:flex gap-8"} items-center ml-auto`}
          aria-label="Main"
        >
          {nav.map((item) => {
            const active = pathname?.startsWith(item.href.replace(/\/$/, ""));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`draw-link text-sm ${
                  active ? "text-bone" : "text-muted hover:text-bone"
                } transition-colors`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={`${long ? "lg:hidden" : "md:hidden"} ml-auto flex items-center gap-4`}>
          <button
            className="text-muted hover:text-bone p-1"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? labels.accessibility.closeMenu : labels.accessibility.openMenu}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
              {menuOpen ? (
                <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="1.5" />
              ) : (
                <path d="M2 5h16M2 10h16M2 15h16" stroke="currentColor" strokeWidth="1.5" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          className={`${long ? "lg:hidden" : "md:hidden"} border-t border-line bg-ink px-6 py-6 flex flex-col gap-5`}
          aria-label="Main mobile"
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className="font-display text-2xl text-bone"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/commissions/"
            onClick={() => setMenuOpen(false)}
            className="text-sm text-muted"
          >
            {status}
          </Link>
        </nav>
      )}
    </header>
  );
}
