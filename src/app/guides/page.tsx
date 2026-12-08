import { ArrowRight, BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { JsonLd } from '@/components/seo/JsonLd';
import { Container } from '@/components/ui/Container';
import { absoluteUrl, breadcrumbJsonLd, pageMetadata } from '@/config/metadata';
import {
  ANALYZER_PAGE,
  GUIDE_GROUP_ORDER,
  GUIDE_GROUPS,
  GUIDES,
  guidePath,
} from '@/content/guides';
import { formatDate } from '@/lib/utils/format';

const TITLE = 'Guides PDF : diagnostiquer et vérifier vos documents';
const DESCRIPTION =
  'Guides pratiques pour résoudre un PDF qui ne s’ouvre pas, reconnaître un PDF scanné, vérifier sa qualité, ses métadonnées et son accessibilité.';

export const metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: '/guides' });

export default function GuidesPage() {
  return (
    <div className="pb-20">
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: TITLE,
            description: DESCRIPTION,
            url: absoluteUrl('/guides'),
            inLanguage: 'fr-FR',
            hasPart: GUIDES.map((guide) => ({
              '@type': 'TechArticle',
              headline: guide.title,
              url: absoluteUrl(guidePath(guide.slug)),
            })),
          },
          breadcrumbJsonLd([
            { name: 'Accueil', path: '/' },
            { name: 'Guides', path: '/guides' },
          ]),
        ]}
      />
      <header className="border-b border-ink-150 bg-hero">
        <Container className="py-10 sm:py-14">
          <nav aria-label="Fil d’Ariane">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-500">
              <li className="flex items-center gap-1.5">
                <Link href="/" className="hover:text-accent-700 hover:underline">
                  Accueil
                </Link>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </li>
              <li aria-current="page" className="font-medium text-ink-700">
                Guides
              </li>
            </ol>
          </nav>
          <p className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent-700">
            <BookOpen className="size-4" aria-hidden="true" />
            Guides pratiques
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl leading-tight font-bold sm:text-4xl">
            Comprendre et diagnostiquer vos documents PDF
          </h1>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-600">
            Des réponses concrètes aux questions les plus fréquentes sur les PDF : comment les
            reconnaître, les vérifier et les corriger, avec ou sans PDFCheck.
          </p>
        </Container>
      </header>
      <Container className="mt-10 space-y-12">
        {GUIDE_GROUP_ORDER.map((group) => (
          <section key={group} aria-labelledby={`groupe-${group}`}>
            <h2 id={`groupe-${group}`} className="text-2xl font-bold">
              {GUIDE_GROUPS[group].title}
            </h2>
            <p className="mt-2 max-w-3xl leading-relaxed text-ink-600">
              {GUIDE_GROUPS[group].description}
            </p>
            <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {GUIDES.filter((guide) => guide.group === group).map((guide) => (
                <li key={guide.slug}>
                  <article className="flex h-full flex-col rounded-xl border border-ink-150 bg-white p-6 shadow-soft">
                    <h3 className="text-lg leading-snug font-semibold">
                      <Link href={guidePath(guide.slug)} className="hover:text-accent-700">
                        {guide.title}
                      </Link>
                    </h3>
                    <p className="mt-3 flex-1 leading-relaxed text-ink-600">{guide.description}</p>
                    <p className="mt-4 text-sm text-ink-500">
                      Mis à jour le{' '}
                      <time dateTime={guide.updated}>
                        {formatDate(`${guide.updated}T12:00:00Z`)}
                      </time>
                    </p>
                    <Link
                      href={guidePath(guide.slug)}
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-700 hover:underline"
                      aria-label={`Lire le guide : ${guide.title}`}
                    >
                      Lire le guide
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="rounded-xl border border-accent-100 bg-accent-50/60 p-5 text-ink-700">
          Besoin d’un diagnostic immédiat ?{' '}
          <Link
            href={ANALYZER_PAGE.path}
            className="font-semibold text-accent-700 underline underline-offset-2"
          >
            Analysez votre PDF en ligne
          </Link>
          , sans l’envoyer : l’analyse a lieu dans votre navigateur.
        </p>
      </Container>
    </div>
  );
}
