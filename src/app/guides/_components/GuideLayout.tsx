import { ArrowRight, BookOpen, ChevronRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { JsonLd } from '@/components/seo/JsonLd';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { absoluteUrl, breadcrumbJsonLd, ORGANIZATION, pageMetadata } from '@/config/metadata';
import { ANALYZER_PAGE, getGuide, guidePath, type GuideMeta } from '@/content/guides';
import { formatDate } from '@/lib/utils/format';

export interface GuideSection {
  id: string;
  title: string;
  content: ReactNode;
}

/** Styles de lecture du contenu des guides (pas de plugin de typographie : styles ciblés). */
const PROSE =
  'space-y-4 text-[1.0625rem] leading-relaxed text-ink-700 [&_a]:font-medium [&_a]:text-accent-700 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-accent-800 [&_h3]:pt-3 [&_h3]:font-sans [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink-900 [&_strong]:font-semibold [&_strong]:text-ink-900 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_li]:pl-1 [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-ink-50 [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-[0.9em] [&_:not(pre)>code]:text-ink-900 [&_kbd]:rounded [&_kbd]:border [&_kbd]:border-ink-200 [&_kbd]:bg-white [&_kbd]:px-1.5 [&_kbd]:py-0.5 [&_kbd]:font-sans [&_kbd]:text-[0.85em] [&_kbd]:shadow-soft';

/** Métadonnées d'un guide : balise <title> rédigée pour la recherche, description, dates, Open Graph. */
export function guideMetadata(guide: GuideMeta) {
  return pageMetadata({
    title: guide.seoTitle ?? guide.title,
    description: guide.description,
    path: guidePath(guide.slug),
    type: 'article',
    published: guide.published,
    updated: guide.updated,
  });
}

/** Bloc de commande (copiable tel quel). Retour à la ligne visuel plutôt qu'un défilement horizontal. */
export function Command({ children }: { children: string }) {
  return (
    <pre className="rounded-lg bg-ink-900 px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-ink-50">
      <code>{children}</code>
    </pre>
  );
}

/** Encadré de mise en garde ou de conseil. */
export function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="rounded-xl border border-accent-100 bg-accent-50/60 px-5 py-4 text-[0.9875rem]">
      <p className="font-semibold text-ink-900">{title}</p>
      <div className="mt-1.5 space-y-2 text-ink-700">{children}</div>
    </aside>
  );
}

function Breadcrumb({ title }: { title: string }) {
  const items = [
    { href: '/', label: 'Accueil' },
    { href: '/guides', label: 'Guides' },
  ];
  return (
    <nav aria-label="Fil d’Ariane">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-500">
        {items.map((item) => (
          <li key={item.href} className="flex items-center gap-1.5">
            <Link href={item.href} className="hover:text-accent-700 hover:underline">
              {item.label}
            </Link>
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </li>
        ))}
        <li aria-current="page" className="font-medium text-ink-700">
          {title}
        </li>
      </ol>
    </nav>
  );
}

function TableOfContents({ sections }: { sections: readonly GuideSection[] }) {
  return (
    <nav
      aria-labelledby="sommaire-titre"
      className="rounded-xl border border-ink-150 bg-white p-5 shadow-soft"
    >
      <h2 id="sommaire-titre" className="font-sans text-sm font-semibold text-ink-900">
        Sommaire
      </h2>
      <ol className="mt-3 space-y-2 text-sm">
        {sections.map((section, index) => (
          <li key={section.id} className="flex gap-2">
            <span className="text-ink-500 tabular-nums">{index + 1}.</span>
            <a
              href={`#${section.id}`}
              className="text-ink-600 hover:text-accent-700 hover:underline"
            >
              {section.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function AnalyzeCta() {
  return (
    <div className="rounded-xl border border-accent-100 bg-accent-50/60 p-5">
      <p className="flex items-center gap-2 font-sans text-sm font-semibold text-ink-900">
        <ShieldCheck className="size-4 text-accent-600" aria-hidden="true" />
        Vérifiez votre document
      </p>
      <p className="mt-2 text-sm leading-relaxed text-ink-600">
        PDFCheck réalise ces vérifications dans votre navigateur, sans envoyer le fichier.
      </p>
      <ButtonLink href={ANALYZER_PAGE.path} size="sm" className="mt-4 w-full">
        Analyser un PDF
        <ArrowRight aria-hidden="true" />
      </ButtonLink>
    </div>
  );
}

/** Gabarit d'un guide : fil d'Ariane, sommaire, sections, points clés, guides liés, données structurées. */
export function GuideLayout({
  guide,
  lead,
  sections,
  keyPoints,
}: {
  guide: GuideMeta;
  lead: ReactNode;
  sections: readonly GuideSection[];
  keyPoints: readonly string[];
}) {
  const path = guidePath(guide.slug);
  const related = guide.related.map(getGuide);
  return (
    <article className="pb-20">
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'TechArticle',
            headline: guide.title,
            description: guide.description,
            inLanguage: 'fr-FR',
            datePublished: guide.published,
            dateModified: guide.updated,
            author: ORGANIZATION,
            publisher: ORGANIZATION,
            mainEntityOfPage: absoluteUrl(path),
            image: absoluteUrl('/opengraph-image'),
          },
          breadcrumbJsonLd([
            { name: 'Accueil', path: '/' },
            { name: 'Guides', path: '/guides' },
            { name: guide.shortTitle, path },
          ]),
        ]}
      />
      <header className="border-b border-ink-150 bg-hero">
        <Container className="py-10 sm:py-14">
          <Breadcrumb title={guide.shortTitle} />
          <p className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent-700">
            <BookOpen className="size-4" aria-hidden="true" />
            Guide pratique
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl leading-tight font-bold text-balance sm:text-4xl">
            {guide.title}
          </h1>
          <div className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-600">{lead}</div>
          <p className="mt-4 text-sm text-ink-500">
            Mis à jour le{' '}
            <time dateTime={guide.updated}>{formatDate(`${guide.updated}T12:00:00Z`)}</time>
          </p>
        </Container>
      </header>

      <Container className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="max-w-3xl min-w-0">
          <div className="lg:hidden">
            <TableOfContents sections={sections} />
          </div>
          <div className="mt-10 space-y-12 lg:mt-0">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-titre`}
                className="scroll-mt-24"
              >
                <h2 id={`${section.id}-titre`} className="text-2xl leading-snug font-bold">
                  {section.title}
                </h2>
                <div className={`mt-4 ${PROSE}`}>{section.content}</div>
              </section>
            ))}
          </div>

          <section
            aria-labelledby="a-retenir"
            className="mt-12 rounded-xl border border-ink-150 bg-ink-25 p-6"
          >
            <h2 id="a-retenir" className="font-sans text-lg font-semibold">
              À retenir
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-ink-700">
              {keyPoints.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block lg:self-start">
          <TableOfContents sections={sections} />
          <AnalyzeCta />
        </aside>
      </Container>

      <Container className="mt-14">
        <div className="lg:hidden">
          <AnalyzeCta />
        </div>
        <section aria-labelledby="guides-lies" className="mt-10 lg:mt-0">
          <h2 id="guides-lies" className="font-sans text-lg font-semibold">
            Guides liés
          </h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {related.map((item) => (
              <li key={item.slug}>
                <Link
                  href={guidePath(item.slug)}
                  className="flex h-full flex-col rounded-xl border border-ink-150 bg-white p-5 shadow-soft transition-[box-shadow,border-color] hover:border-accent-200 hover:shadow-card"
                >
                  <span className="font-sans font-semibold text-ink-900">{item.title}</span>
                  <span className="mt-2 text-sm leading-relaxed text-ink-600">
                    {item.description}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </Container>
    </article>
  );
}
