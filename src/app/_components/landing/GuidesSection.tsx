import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { SectionHeading } from '@/components/ui/SectionHeading';
import {
  ANALYZER_PAGE,
  GUIDE_GROUP_ORDER,
  GUIDE_GROUPS,
  GUIDES,
  guidePath,
} from '@/content/guides';

/** Accès aux guides depuis l’accueil : chaque guide est lié par son titre, qui décrit la question traitée. */
export function GuidesSection() {
  return (
    <section
      id="guides"
      aria-labelledby="guides-title"
      className="border-t border-ink-150 py-20 sm:py-28"
    >
      <Container>
        <SectionHeading
          id="guides-title"
          eyebrow="Guides pratiques"
          title="Comprendre et corriger vos PDF"
          description="Des réponses détaillées aux questions les plus courantes, avec la marche à suivre, que vous utilisiez PDFCheck ou un autre outil."
        />
        <div className="mt-14 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {GUIDE_GROUP_ORDER.map((group) => (
            <article
              key={group}
              className="rounded-xl border border-ink-150 bg-white p-5 shadow-soft sm:p-7"
            >
              <h3 className="text-lg font-semibold">{GUIDE_GROUPS[group].title}</h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-600">
                {GUIDE_GROUPS[group].description}
              </p>
              <ul className="mt-5 divide-y divide-ink-100 border-t border-ink-100">
                {GUIDES.filter((guide) => guide.group === group).map((guide) => (
                  <li key={guide.slug}>
                    <Link
                      href={guidePath(guide.slug)}
                      className="group flex items-center justify-between gap-4 py-3.5 font-medium text-ink-800 hover:text-accent-700"
                    >
                      {guide.title}
                      <ArrowRight
                        className="size-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-600 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="mt-10 flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-center sm:gap-6">
          <Link
            href="/guides"
            className="inline-flex items-center gap-1.5 font-semibold text-accent-700 hover:underline"
          >
            Tous les guides
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href={ANALYZER_PAGE.path}
            className="inline-flex items-center gap-1.5 font-semibold text-accent-700 hover:underline"
          >
            {ANALYZER_PAGE.title}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </p>
      </Container>
    </section>
  );
}
