import { formatList, formatNumber, plural } from '@/lib/utils/format';
import { BOOKMARKS_MIN_PAGES } from '../constants';
import type { Check, DocumentFacts, PdfFacts } from '../types';
import { info, pass, unique, unverified } from './helpers';

function doc(document: DocumentFacts | null): DocumentFacts {
  if (!document) throw new Error('Document non ouvert');
  return document;
}

/** Libellé lisible d'une étiquette de langue (« français (France) (fr-FR) »), si elle est valide. */
export function describeLanguage(tag: string): { valid: boolean; label: string } {
  try {
    const [canonical] = Intl.getCanonicalLocales(tag);
    const name = canonical
      ? new Intl.DisplayNames(['fr'], { type: 'language' }).of(canonical)
      : undefined;
    return {
      valid: Boolean(canonical),
      label: name && name !== canonical ? `${name} (${tag})` : tag,
    };
  } catch {
    return { valid: false, label: tag };
  }
}

/** Le document déclare-t-il une structure balisée ? null si on ne peut pas le savoir. */
function taggedState(facts: PdfFacts): boolean | null {
  const document = doc(facts.document);
  if (document.marked || facts.pages.some((page) => page.structure !== null)) return true;
  const structureAnalyzed = facts.pages.some(
    (page) => !page.skipped.includes('structure') && !page.failures.includes('structure'),
  );
  if (document.unavailable.includes('markInfo') || !structureAnalyzed) return null;
  return false;
}

export const accessibilityChecks: Check[] = [
  {
    id: 'accessibility.tagged',
    category: 'accessibility',
    label: 'Balisage (PDF structuré)',
    weight: 3,
    requires: ['opened'],
    run(facts) {
      const tagged = taggedState(facts);
      if (tagged === null) {
        return [
          unverified(
            'Balisage non vérifié',
            'Ni les informations de balisage du document ni la structure de ses pages n’ont pu être lues.',
          ),
        ];
      }
      if (tagged) {
        return [
          pass(
            'Structure balisée déclarée',
            'Le document déclare une structure logique (PDF balisé). La qualité de ce balisage — ordre de lecture, titres, listes, tableaux — n’est pas évaluée et nécessite une vérification humaine.',
          ),
        ];
      }
      return [
        {
          severity: 'warning',
          title: 'Document non balisé',
          message:
            'Aucune structure logique n’a été trouvée. Sans balisage, les technologies d’assistance ne peuvent restituer ni l’ordre de lecture, ni les titres, listes ou tableaux. Le balisage est l’un des prérequis des référentiels d’accessibilité (RGAA, WCAG, PDF/UA).',
          recommendation:
            'Exportez le PDF avec l’option « PDF balisé » (Word, LibreOffice, InDesign) ou ajoutez le balisage avec un outil spécialisé.',
        },
      ];
    },
  },
  {
    id: 'accessibility.language',
    category: 'accessibility',
    label: 'Déclaration de langue',
    weight: 2,
    requires: ['metadata'],
    run(facts) {
      const document = doc(facts.document);
      const structureLanguages = unique(
        facts.pages.flatMap((page) => page.structure?.languages ?? []),
      );
      const otherSources = [
        document.xmp.languages.length > 0 &&
          `métadonnées XMP : ${document.xmp.languages.join(', ')}`,
        structureLanguages.length > 0 &&
          `éléments de structure : ${structureLanguages.slice(0, 5).join(', ')}`,
      ].filter((source): source is string => Boolean(source));

      if (document.language) {
        const { valid, label } = describeLanguage(document.language);
        if (!valid) {
          return [
            {
              severity: 'warning',
              title: 'Déclaration de langue invalide',
              message: `Le document déclare la langue « ${document.language} », qui n’est pas une étiquette de langue valide (BCP 47) : les lecteurs d’écran risquent de l’ignorer.`,
              recommendation: 'Utilisez une étiquette normalisée, par exemple « fr-FR » ou « fr ».',
            },
          ];
        }
        return [
          {
            ...pass('Langue déclarée', `${label}, déclarée au niveau du document (/Lang).`),
            details:
              otherSources.length > 0
                ? [`Autres déclarations : ${formatList(otherSources)}`]
                : undefined,
          },
        ];
      }
      if (otherSources.length > 0) {
        return [
          {
            severity: 'warning',
            title: 'Langue non déclarée au niveau du document',
            message: `Des indications de langue existent (${formatList(otherSources)}), mais pas la déclaration principale (/Lang) sur laquelle s’appuient les lecteurs d’écran.`,
            recommendation:
              'Définissez la langue du document (par exemple « fr-FR ») dans ses propriétés ou dans votre logiciel d’export.',
          },
        ];
      }
      return [
        {
          severity: 'warning',
          title: 'Aucune déclaration de langue',
          message:
            'Aucune langue n’est déclarée, ni dans le catalogue du document (/Lang), ni dans les métadonnées XMP, ni dans la structure analysée. Les lecteurs d’écran ne peuvent pas choisir la bonne prononciation.',
          recommendation:
            'Définissez la langue (par exemple « fr-FR ») dans les propriétés du document ou dans votre logiciel d’export.',
        },
      ];
    },
  },
  {
    id: 'accessibility.display-title',
    category: 'accessibility',
    label: 'Affichage du titre',
    weight: 1,
    requires: ['metadata', 'viewerPreferences'],
    run(facts) {
      const document = doc(facts.document);
      if (!document.info.title && !document.xmp.title) return [];
      if (document.displayDocTitle === true) {
        return [
          pass(
            'Titre affiché',
            'Les lecteurs PDF affichent le titre plutôt que le nom du fichier.',
          ),
        ];
      }
      return [
        info(
          'Titre non affiché à l’ouverture',
          'Les lecteurs PDF affichent le nom du fichier au lieu du titre du document (préférence DisplayDocTitle).',
          {
            recommendation:
              'Activez l’option « Afficher le titre du document » dans les propriétés d’affichage initial.',
          },
        ),
      ];
    },
  },
  {
    id: 'accessibility.bookmarks',
    category: 'accessibility',
    label: 'Signets de navigation',
    weight: 1,
    requires: ['outline'],
    run(facts) {
      const document = doc(facts.document);
      if (document.pageCount < BOOKMARKS_MIN_PAGES) return [];
      if (document.outlineItemCount > 0) {
        return [
          pass(
            'Signets présents',
            `Le document contient ${plural(document.outlineItemCount, 'signet')}.`,
          ),
        ];
      }
      return [
        {
          severity: 'warning',
          title: 'Aucun signet',
          message: `Pour un document de ${formatNumber(document.pageCount)} pages, les signets facilitent nettement la navigation, en particulier avec un lecteur d’écran.`,
          recommendation:
            'Générez les signets à partir des titres lors de l’export (option « Créer des signets »).',
        },
      ];
    },
  },
  {
    id: 'accessibility.alt-text',
    category: 'accessibility',
    label: 'Textes alternatifs des illustrations',
    weight: 2,
    requires: ['opened'],
    run(facts) {
      const pages = facts.pages.filter((page) => page.structure);
      const figures = pages.reduce((sum, page) => sum + (page.structure?.figureCount ?? 0), 0);
      if (figures === 0) return [];
      const missingPages = pages
        .filter((page) => (page.structure?.figuresWithoutAlt ?? 0) > 0)
        .map((page) => page.pageNumber);
      const missing = pages.reduce(
        (sum, page) => sum + (page.structure?.figuresWithoutAlt ?? 0),
        0,
      );
      if (missing === 0) {
        return [
          pass(
            'Textes alternatifs présents',
            `${figures > 1 ? `Les ${formatNumber(figures)} illustrations balisées disposent` : 'L’illustration balisée dispose'} d’un texte alternatif. Sa pertinence n’est pas évaluée.`,
          ),
        ];
      }
      return [
        {
          severity: 'warning',
          title: `${plural(missing, 'illustration', 'illustrations')} sans texte alternatif`,
          message: 'Les lecteurs d’écran ne peuvent pas décrire ces images.',
          recommendation:
            'Ajoutez un texte alternatif à chaque image porteuse d’information ; marquez les images décoratives comme artefacts.',
          pages: missingPages,
        },
      ];
    },
  },
];
