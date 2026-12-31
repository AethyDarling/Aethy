import type { Metadata } from "next";
import { getCommissions, getSite } from "@/lib/content";
import { contactLink } from "@/lib/contact";
import { fill } from "@/lib/text";
import SectionHeading from "@/components/SectionHeading";
import Reveal from "@/components/Reveal";
import TierExamples from "@/components/commissions/TierExamples";

export function generateMetadata(): Metadata {
  const { text } = getCommissions();
  return { title: text.seoTitle, description: text.seoDescription };
}

export default function CommissionsPage() {
  const c = getCommissions();
  const site = getSite();
  const t = c.text;
  const open = c.commissionsOpen;
  const contact = contactLink(site, t.emailSubject, t.discordServerLink);
  // Sections the artist hasn't written yet stay off the page entirely,
  // so it reads as finished at every stage of being filled in.
  const hasDetails =
    c.tiers.length > 0 ||
    c.terms.length > 0 ||
    c.willDraw.length > 0 ||
    c.wontDraw.length > 0 ||
    Boolean(c.pricingSheet);

  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={t.title}>
        <span className="text-sm text-muted mb-2 shrink-0">
          {open ? t.statusOpen : t.statusClosed}
        </span>
      </SectionHeading>

      <Reveal>
        <p className="text-bone text-lg sm:text-xl leading-relaxed max-w-2xl mb-16 sm:mb-20">
          {open
            ? c.howToOrder
            : hasDetails
              ? t.closedWithDetails
              : t.closedNoDetails}
        </p>
      </Reveal>

      {/* Optional pricing-sheet graphic supplied by the artist. */}
      {c.pricingSheet && (
        <Reveal>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={c.pricingSheet}
            alt={t.pricingSheetAlt}
            className="w-full border border-line mb-16"
          />
        </Reveal>
      )}

      {/* Tiers; hidden until prices are written in content/pages/commissions.yml */}
      {c.tiers.length > 0 && (
        <div className="grid md:grid-cols-3 gap-6 mb-20">
          {c.tiers.map((tier, i) => (
            <Reveal key={tier.name} delay={i * 0.08}>
              <div className="trace border border-line p-8 h-full flex flex-col">
                <h2 className="font-display text-2xl sm:text-3xl text-bone">
                  {tier.name}
                </h2>
                {typeof tier.priceFrom === "number" ? (
                  <p className="font-sans text-lg text-bone mt-2 mb-4">
                    {tier.currency}
                    {tier.priceFrom}
                    <span className="text-muted text-xs ml-2">{t.from}</span>
                  </p>
                ) : tier.priceNote ? (
                  <p className="font-sans text-sm text-muted mt-2 mb-4">
                    {tier.priceNote}
                  </p>
                ) : (
                  <span className="block mb-4" />
                )}
                <p className="text-muted text-sm leading-relaxed mb-6">
                  {tier.description}
                </p>
                <TierExamples
                  examples={tier.examples}
                  alt={fill(t.exampleAlt, { tier: tier.name })}
                />
              </div>
            </Reveal>
          ))}
        </div>
      )}

      {/* Will / won't draw; each column appears only once it has entries */}
      {(c.willDraw.length > 0 || c.wontDraw.length > 0) && (
        <div className="grid md:grid-cols-2 gap-x-16 gap-y-10 mb-20 max-w-4xl">
          {c.willDraw.length > 0 && (
            <Reveal>
              <div className="border-t border-line pt-6">
                <h2 className="text-sm text-bone mb-6">{t.willDrawTitle}</h2>
                <ul className="space-y-3">
                  {c.willDraw.map((item) => (
                    <li key={item} className="text-sm text-muted flex gap-4">
                      <span aria-hidden className="text-bone">＋</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          )}
          {c.wontDraw.length > 0 && (
            <Reveal delay={0.08}>
              <div className="border-t border-line pt-6">
                <h2 className="text-sm text-bone mb-6">{t.wontDrawTitle}</h2>
                <ul className="space-y-3">
                  {c.wontDraw.map((item) => (
                    <li key={item} className="text-sm text-muted flex gap-4">
                      <span aria-hidden className="text-muted">－</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          )}
        </div>
      )}

      {/* Terms; hidden until written */}
      {c.terms.length > 0 && (
        <Reveal>
          <SectionHeading title={t.termsTitle} />
          <ol className="max-w-2xl space-y-4 mb-20">
            {c.terms.map((term, i) => (
              <li key={term} className="flex gap-5 text-sm text-muted leading-relaxed">
                <span className="text-sm text-bone shrink-0">{i + 1}.</span>
                {term}
              </li>
            ))}
          </ol>
        </Reveal>
      )}

      {/* Contact CTA */}
      <Reveal>
        <div className="border border-line py-16 sm:py-24 px-8 text-center">
          <h2 className="font-display text-4xl sm:text-5xl text-bone leading-[0.95] mb-6">
            {t.contactTitle}
          </h2>
          <p className="text-muted text-sm mb-10 max-w-md mx-auto leading-relaxed">
            {c.tiers.length > 0
              ? t.contactWithTiers
              : t.contactNoTiers}
          </p>
          {contact && (
            <a
              href={contact.href}
              target={contact.target}
              rel={contact.rel}
              className="inline-block border border-bone bg-bone text-ink font-sans text-xs uppercase tracking-[0.08em] px-10 py-4 hover:bg-transparent hover:text-bone transition-colors"
            >
              {contact.label}
            </a>
          )}
          {site.discordName && (
            <p className="text-bone text-sm mt-8">
              {fill(t.discordLine, { discord: site.discordName })}
            </p>
          )}
          {/* With no email, the main button is already the server link. */}
          {site.email && site.discordServer && (
            <p className={site.discordName ? "mt-3" : "mt-8"}>
              <a
                href={site.discordServer}
                target="_blank"
                rel="noopener noreferrer"
                className="draw-link text-sm text-muted hover:text-bone transition-colors"
              >
                {t.discordServerLink}
              </a>
            </p>
          )}
        </div>
      </Reveal>
    </div>
  );
}
