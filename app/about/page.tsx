import type { Metadata } from "next";
import { getAbout, getCommissions, getSite } from "@/lib/content";
import { contactLink } from "@/lib/contact";
import SectionHeading from "@/components/SectionHeading";
import Reveal from "@/components/Reveal";

export function generateMetadata(): Metadata {
  const { text } = getAbout();
  return { title: text.seoTitle, description: text.seoDescription };
}

export default function AboutPage() {
  const a = getAbout();
  const site = getSite();
  const t = a.text;
  const contact = contactLink(site, t.emailSubject, getCommissions().text.discordServerLink);
  return (
    <div className="container-page pt-16 sm:pt-24">
      <SectionHeading title={t.title} />

      <div className="grid lg:grid-cols-[7fr_4fr] gap-14 lg:gap-20">
        <Reveal>
          <div className="text-bone leading-relaxed space-y-6 max-w-2xl">
            {a.paragraphs.map((para, i) => (
              <p
                key={i}
                className={i === 0 ? "text-xl sm:text-2xl leading-snug" : "text-muted"}
              >
                {para}
              </p>
            ))}
          </div>

          {site.credits.length > 0 && (
            <div className="mt-20">
              <h2 className="font-display text-2xl text-bone pb-4 border-b border-line max-w-2xl">
                {t.creditsTitle}
              </h2>
              <ul className="max-w-2xl">
                {site.credits.map((credit) => (
                  <li
                    key={credit}
                    className="py-4 border-b border-line text-sm text-bone"
                  >
                    {credit}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {a.whatIDo.length > 0 && (
            <div className="mt-20 max-w-2xl">
              <h2 className="font-display text-2xl text-bone pb-4 border-b border-line">
                {t.whatIDoTitle}
              </h2>
              {a.whatIDo.map((item) => (
                <div key={item.title} className="py-6 border-b border-line">
                  <p className="text-bone mb-1">{item.title}</p>
                  <p className="text-muted text-sm leading-relaxed">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Reveal>

        <Reveal delay={0.1}>
          <div className="lg:sticky lg:top-28 border-t border-line lg:border lg:border-line lg:p-8 pt-8">
            {a.portrait && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={a.portrait}
                alt={a.portraitAlt}
                loading="lazy"
                className="w-full aspect-square object-cover border border-line mb-8"
              />
            )}
            <h2 className="font-display text-2xl text-bone mb-6">{t.contactTitle}</h2>
            <ul className="space-y-3 mb-10">
              {site.socials.map((s) => (
                <li key={s.label}>
                  <a
                    href={s.url}
                    target={s.url.startsWith("mailto:") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="draw-link text-sm text-bone hover:text-muted transition-colors"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-muted text-xs mb-5 leading-relaxed">
              {t.contactNote}
            </p>
            {contact && (
              <a
                href={contact.href}
                target={contact.target}
                rel={contact.rel}
                className="inline-block border border-bone text-bone text-sm px-5 py-3 hover:bg-bone hover:text-ink transition-colors"
              >
                {contact.label}
              </a>
            )}
          </div>
        </Reveal>
      </div>
    </div>
  );
}
