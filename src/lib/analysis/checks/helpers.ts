import { ofPages, plural } from '@/lib/utils/format';
import type { FindingDraft, PageFacts, PageOperation, PdfFacts } from '../types';

export function pass(title: string, message: string): FindingDraft {
  return { severity: 'pass', title, message };
}

export function info(
  title: string,
  message: string,
  extra: Partial<FindingDraft> = {},
): FindingDraft {
  return { severity: 'info', title, message, ...extra };
}

export function unverified(
  title: string,
  message: string,
  extra: Partial<FindingDraft> = {},
): FindingDraft {
  return { severity: 'unverified', title, message, ...extra };
}

/** Données d'une page pour une opération donnée. */
type Analyzed<K extends 'text' | 'content' | 'annotations'> = PageFacts & {
  [P in K]: NonNullable<PageFacts[P]>;
};

/** Pages pour lesquelles l'opération a effectivement été menée (donnée disponible). */
export function analyzedPages<K extends 'text' | 'content' | 'annotations'>(
  facts: PdfFacts,
  key: K,
): Analyzed<K>[] {
  return facts.pages.filter((page): page is Analyzed<K> => page[key] !== null);
}

/** Pages lues par PDF.js (dimensions connues). */
export function readablePages(facts: PdfFacts): PageFacts[] {
  return facts.pages.filter((page) => page.readable === true && page.width > 0 && page.height > 0);
}

/** Pages où l'opération n'a pas été menée (hors limites, échec, page illisible ou analyse interrompue). */
export function missingPages(facts: PdfFacts, operation: PageOperation): number[] {
  return facts.pages
    .filter((page) => page.skipped.includes(operation) || page.failures.includes(operation))
    .map((page) => page.pageNumber);
}

/** « (12 pages analysées sur 40) » si l'analyse est partielle, chaîne vide sinon. */
export function coverageNote(facts: PdfFacts, analyzedCount: number): string {
  const total = facts.document?.pageCount ?? facts.pages.length;
  if (analyzedCount >= total) return '';
  return ` (${plural(analyzedCount, 'page analysée', 'pages analysées')} sur ${total})`;
}

/** Constat « non vérifié » pour les pages où une opération a échoué. */
export function failedPagesFinding(
  facts: PdfFacts,
  operation: PageOperation,
  what: string,
): FindingDraft[] {
  const failed = facts.pages
    .filter((page) => page.failures.includes(operation) && page.readable !== false)
    .map((page) => page.pageNumber);
  if (failed.length === 0) return [];
  return [
    unverified(
      `${what} : vérification incomplète`,
      `PDF.js n’a pas pu analyser ce point ${ofPages(failed)}.`,
      {
        pages: failed,
      },
    ),
  ];
}

export function unique<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}

export function truncateList(items: readonly string[], max = 10): string[] {
  return items.length > max
    ? [...items.slice(0, max), `… et ${items.length - max} autre(s)`]
    : [...items];
}
