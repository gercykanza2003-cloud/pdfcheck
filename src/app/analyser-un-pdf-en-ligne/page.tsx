import { ChevronRight, FileSearch, FileText, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { CATEGORY_ICONS } from '@/components/category-icons';
import { JsonLd } from '@/components/seo/JsonLd';
import { ResponsiveTable } from '@/components/ui/ResponsiveTable';
import { Container } from '@/components/ui/Container';
import { absoluteUrl, breadcrumbJsonLd, pageMetadata } from '@/config/metadata';
import { ANALYZER_PAGE, getGuide, GUIDES, guidePath } from '@/content/guides';
import { REPORT_EXAMPLE } from '@/content/report-example';
import { Uploader } from '@/features/analyzer/Uploader';
import { CATEGORIES } from '@/lib/analysis/catalog';
import { checksByCategory, CHECKS } from '@/lib/analysis/checks/registry';
import { MAX_FILE_SIZE, PAGE_LIMITS } from '@/lib/analysis/constants';
import { SCOPE_LIMITS } from '@/lib/analysis/report/limits';
import { formatBytes, formatNumber } from '@/lib/utils/format';

export const metadata = pageMetadata({
  title: ANALYZER_PAGE.seoTitle,
  description: ANALYZER_PAGE.description,
  path: ANALYZER_PAGE.path,
});

const STEPS = [
  {
    icon: FileText,
    title: 'Déposez votre PDF',
    text: `Glissez le fichier dans la zone d’analyse ou sélectionnez-le, jusqu’à ${formatBytes(MAX_FILE_SIZE)}. Son type réel est vérifié d’après son contenu, pas d’après son extension.`,
  },
  {
    icon: MonitorSmartphone,
    title: 'L’analyse s’exécute sur votre appareil',
    text: `PDF.js, le moteur PDF open source de Mozilla, lit le document dans votre navigateur. Les ${formatNumber(CHECKS.length)} contrôles de PDFCheck s’exécutent ensuite localement.`,
  },
  {
    icon: FileSearch,
    title: 'Consultez et téléchargez le rapport',
    text: 'Score de diagnostic, problèmes détectés, avertissements et informations, chacun avec une recommandation. Le rapport se télécharge au format PDF.',
  },
] as const;

const SECTION_TITLE = 'text-2xl font-bold sm:text-3xl';
const INLINE_LINK =
  'font-semibold text-accent-700 underline underline-offset-2 hover:text-accent-800';

/** Largeur affichée de la capture : conteneur de 72 rem moins ses marges intérieures. */
const REPORT_EXAMPLE_SIZES =
  '(min-width: 1152px) 1088px, (min-width: 1024px) calc(100vw - 4rem), (min-width: 640px) calc(100vw - 3rem), calc(100vw - 2rem)';

const qualityGuide = getGuide('verifier-qualite-pdf');
const openingGuide = getGuide('pdf-ne-s-ouvre-pas');

export default function AnalyzerPage() {
  return (
    <>
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: ANALYZER_PAGE.title,
            description: ANALYZER_PAGE.description,
            url: absoluteUrl(ANALYZER_PAGE.path),
            inLanguage: 'fr-FR',
            primaryImageOfPage: {
              '@type': 'ImageObject',
              url: absoluteUrl(REPORT_EXAMPLE.large.src),
              width: REPORT_EXAMPLE.large.width,
              height: REPORT_EXAMPLE.large.height,
              caption: REPORT_EXAMPLE.caption,
            },
          },
          breadcrumbJsonLd([
            { name: 'Accueil', path: '/' },
            { name: ANALYZER_PAGE.shortTitle, path: ANALYZER_PAGE.path },
          ]),
        ]}
      />
      <section aria-labelledby="analyse-titre" className="border-b border-ink-150 bg-hero">
        <Container className="pt-8 pb-16 sm:pt-12 sm:pb-20">
          <nav aria-label="Fil d’Ariane">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-500">
              <li className="flex items-center gap-1.5">
                <Link href="/" className="hover:text-accent-700 hover:underline">
                  Accueil
                </Link>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </li>
              <li aria-current="page" className="font-medium text-ink-700">
                {ANALYZER_PAGE.shortTitle}
              </li>
            </ol>
          </nav>
          <div className="mx-auto mt-8 max-w-3xl text-center">
            <h1
              id="analyse-titre"
              className="text-3xl leading-tight font-extrabold text-balance sm:text-5xl"
            >
              Analyser un PDF en ligne, <span className="text-gradient">sans l’envoyer</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-ink-600">
              Contrairement à la plupart des outils en ligne, PDFCheck ne téléverse pas votre
              document : la page se charge une fois, puis l’analyse a lieu entièrement dans votre
              navigateur.
            </p>
          </div>
          <div id="analyser" className="mt-10 scroll-mt-24">
            <Uploader />
          </div>
        </Container>
      </section>

      <section aria-labelledby="etapes" className="py-16 sm:py-20">
        <Container>
          <h2 id="etapes" className={SECTION_TITLE}>
            Comment se déroule l’analyse
          </h2>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="rounded-xl border border-ink-150 bg-white p-6 shadow-soft"
              >
                <span className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent-50 text-accent-600 ring-1 ring-accent-100">
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-accent-700">Étape {index + 1}</span>
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-ink-600">{step.text}</p>
              </li>
            ))}
          </ol>
          <figure className="mt-12">
            <div className="overflow-hidden rounded-xl border border-ink-150 bg-white shadow-card">
              {/* next/image ne produit pas de srcset pour une image non optimisée (export statique) : les
                  deux largeurs sont générées à la capture, et les dimensions déclarées évitent tout décalage. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={REPORT_EXAMPLE.large.src}
                srcSet={`${REPORT_EXAMPLE.small.src} ${REPORT_EXAMPLE.small.width}w, ${REPORT_EXAMPLE.large.src} ${REPORT_EXAMPLE.large.width}w`}
                sizes={REPORT_EXAMPLE_SIZES}
                width={REPORT_EXAMPLE.large.width}
                height={REPORT_EXAMPLE.large.height}
                alt={REPORT_EXAMPLE.alt}
                loading="lazy"
                decoding="async"
                className="h-auto w-full"
              />
            </div>
            <figcaption className="mt-3 text-center text-sm leading-relaxed text-ink-500">
              {REPORT_EXAMPLE.caption}
            </figcaption>
          </figure>
        </Container>
      </section>

      <section
        aria-labelledby="confidentialite"
        className="border-y border-ink-150 bg-ink-25 py-16 sm:py-20"
      >
        <Container className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 id="confidentialite" className={SECTION_TITLE}>
              Pourquoi l’analyse locale protège vos documents
            </h2>
            <div className="mt-5 space-y-4 text-[1.0625rem] leading-relaxed text-ink-700">
              <p>
                Un service en ligne classique reçoit votre fichier sur ses serveurs pour le traiter.
                Même supprimé ensuite, le document a transité et a pu être stocké, journalisé ou
                sauvegardé.
              </p>
              <p>
                PDFCheck est un site statique : il n’existe aucun serveur applicatif capable de
                recevoir un fichier. La politique de sécurité du site interdit en outre au
                navigateur toute connexion vers un autre domaine. Vous pouvez donc analyser des
                contrats, des documents RH ou des dossiers clients sans qu’ils quittent votre
                appareil.
              </p>
              <p>
                Le rapport n’est conservé nulle part : il disparaît à la fermeture de l’onglet, sauf
                si vous le téléchargez. Les extraits du contenu de votre document n’y figurent
                jamais.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-ink-150 bg-white p-6 shadow-soft">
            <h3 className="flex items-center gap-2 text-lg font-semibold">
              <ShieldCheck className="size-5 text-accent-600" aria-hidden="true" />
              Vérifiez-le vous-même
            </h3>
            <ol className="mt-4 list-decimal space-y-3 pl-5 leading-relaxed text-ink-700">
              <li>
                Ouvrez les outils de développement de votre navigateur (<kbd>F12</kbd>, ou{' '}
                <kbd>⌥</kbd> + <kbd>⌘</kbd> + <kbd>I</kbd> sur Mac), onglet <strong>Réseau</strong>.
              </li>
              <li>Analysez un document avec la zone ci-dessus.</li>
              <li>
                Observez les requêtes : seuls les fichiers du site (scripts, moteur PDF.js, polices)
                sont chargés. Aucune requête n’envoie votre document.
              </li>
            </ol>
            <p className="mt-4 text-sm leading-relaxed text-ink-500">
              Les requêtes émises pendant l’analyse chargent uniquement le moteur PDF.js et ses
              ressources (tables de caractères, décodeurs d’images), depuis le site lui-même et au
              besoin.
            </p>
          </div>
        </Container>
      </section>

      <section aria-labelledby="verifications" className="py-16 sm:py-20">
        <Container>
          <h2 id="verifications" className={SECTION_TITLE}>
            Ce que l’analyse vérifie
          </h2>
          <p className="mt-3 max-w-3xl text-lg leading-relaxed text-ink-600">
            {formatNumber(CHECKS.length)} contrôles techniques, répartis en{' '}
            {formatNumber(CATEGORIES.length)} domaines.
          </p>
          <ResponsiveTable
            className="mt-8 text-base leading-relaxed text-ink-700"
            caption="Domaines contrôlés par PDFCheck"
            columns={[
              { key: 'domain', label: 'Domaine', rowHeader: true },
              { key: 'scope', label: 'Ce qui est vérifié' },
              { key: 'count', label: 'Contrôles', align: 'right' },
            ]}
            rows={CATEGORIES.map((category) => {
              const Icon = CATEGORY_ICONS[category.id];
              return {
                id: category.id,
                cells: {
                  domain: (
                    <span className="inline-flex items-center gap-2">
                      <Icon className="size-4 shrink-0 text-accent-600" aria-hidden="true" />
                      {category.label}
                    </span>
                  ),
                  scope: category.description,
                  count: (
                    <span className="font-semibold text-ink-900 tabular-nums">
                      {checksByCategory(category.id).length}
                    </span>
                  ),
                },
              };
            })}
          />
          <p className="mt-8 max-w-3xl leading-relaxed text-ink-600">
            Pour savoir à quoi correspondent ces critères selon l’usage du document (impression,
            écran, archivage), lisez le guide{' '}
            <Link href={guidePath(qualityGuide.slug)} className={INLINE_LINK}>
              vérifier la qualité d’un PDF
            </Link>
            . Si votre fichier refuse de s’ouvrir, l’analyse indique s’il est complet, endommagé ou
            protégé : voir aussi{' '}
            <Link href={guidePath(openingGuide.slug)} className={INLINE_LINK}>
              pourquoi un PDF ne s’ouvre pas
            </Link>
            .
          </p>
        </Container>
      </section>

      <section
        aria-labelledby="rapport"
        className="border-t border-ink-150 bg-ink-25 py-16 sm:py-20"
      >
        <Container className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 id="rapport" className={SECTION_TITLE}>
              Ce que contient le rapport
            </h2>
            <ul className="mt-5 list-disc space-y-2.5 pl-5 text-[1.0625rem] leading-relaxed text-ink-700">
              <li>le nom, la taille, le nombre de pages et la date de l’analyse ;</li>
              <li>
                un <strong>score de diagnostic</strong> sur 100, calculé uniquement à partir des
                contrôles réellement exécutés, avec sa grille de calcul détaillée ;
              </li>
              <li>
                les résultats classés en <strong>problèmes détectés</strong>,{' '}
                <strong>avertissements</strong> et <strong>informations</strong>, chacun avec une
                explication et une recommandation ;
              </li>
              <li>les pages concernées par chaque constat ;</li>
              <li>les limites du diagnostic : ce qui n’a pas pu être vérifié, et pourquoi.</li>
            </ul>
            <p className="mt-4 leading-relaxed text-ink-600">
              Le score est un indicateur interne à PDFCheck : ce n’est ni un score officiel de
              conformité, ni une mesure de l’accessibilité.
            </p>
          </div>
          <div>
            <h2 className={SECTION_TITLE}>Limites à connaître</h2>
            <ul className="mt-5 space-y-4">
              <li className="rounded-lg bg-white px-4 py-3 ring-1 ring-ink-150">
                <p className="font-semibold text-ink-900">Taille et volume</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-600">
                  Fichiers jusqu’à {formatBytes(MAX_FILE_SIZE)}. Le texte et les liens sont analysés
                  sur les {formatNumber(PAGE_LIMITS.text)} premières pages, les polices et les
                  images sur les {formatNumber(PAGE_LIMITS.content)} premières ; le rapport le
                  signale le cas échéant.
                </p>
              </li>
              {SCOPE_LIMITS.map((limit) => (
                <li key={limit.id} className="rounded-lg bg-white px-4 py-3 ring-1 ring-ink-150">
                  <p className="font-semibold text-ink-900">{limit.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-ink-600">{limit.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      <section aria-labelledby="guides" className="py-16 sm:py-20">
        <Container>
          <h2 id="guides" className={SECTION_TITLE}>
            Pour aller plus loin
          </h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-2">
            {GUIDES.map((guide) => (
              <li key={guide.slug}>
                <Link
                  href={guidePath(guide.slug)}
                  className="flex h-full flex-col rounded-xl border border-ink-150 bg-white p-5 shadow-soft transition-[box-shadow,border-color] hover:border-accent-200 hover:shadow-card"
                >
                  <span className="font-sans font-semibold text-ink-900">{guide.title}</span>
                  <span className="mt-2 text-sm leading-relaxed text-ink-600">
                    {guide.description}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
