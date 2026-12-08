import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ENGINE_VERSION, PAGE_LIMITS, TIMEOUTS } from '../constants';
import { throwIfAborted } from '../errors';
import { TimeoutError, withTimeout } from '../pdfjs/timeout';
import type {
  DocumentAccess,
  FileFacts,
  FontFacts,
  OpenError,
  PageFacts,
  PdfFacts,
  RawFacts,
} from '../types';
import { collectDocumentFacts } from './document-facts';
import { collectPageFacts, emptyPage, type FontDescriptor } from './page-facts';

const SUBSET_PREFIX = /^[A-Z]{6}\+/;
const MIN_EXCERPT_LENGTH = 20;

export interface CollectOptions {
  file: FileFacts;
  raw: RawFacts;
  passwordUsed: boolean;
  startedAt: number;
  signal?: AbortSignal;
  pageLimits?: { text: number; content: number };
  pageTimeoutMs?: number;
  onPageProgress?: (done: number, total: number) => void;
}

function mergeFont(fonts: Map<string, FontFacts>, font: FontDescriptor, pageNumber: number) {
  const existing = fonts.get(font.id);
  if (existing) {
    if (existing.pages.at(-1) !== pageNumber) existing.pages.push(pageNumber);
    return;
  }
  fonts.set(font.id, {
    id: font.id,
    name: font.rawName.replace(SUBSET_PREFIX, ''),
    type: font.type,
    embedded: font.embedded,
    subset: SUBSET_PREFIX.test(font.rawName),
    isType3: font.isType3 || font.type === 'Type3',
    pages: [pageNumber],
  });
}

function analysisMeta(
  startedAt: number,
  pageLimits: { text: number; content: number },
  interruptedAtPage: number | null,
) {
  return {
    engineVersion: ENGINE_VERSION,
    analyzedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - startedAt),
    pageLimits,
    interruptedAtPage,
  };
}

/** Faits d'un document que PDF.js n'a pas ouvert : seules les données de fichier sont connues. */
export function inaccessibleFacts(options: {
  file: FileFacts;
  raw: RawFacts;
  access: Exclude<DocumentAccess, 'opened'>;
  openError: OpenError | null;
  startedAt: number;
}): PdfFacts {
  return {
    file: options.file,
    raw: options.raw,
    access: options.access,
    openError: options.openError,
    passwordUsed: false,
    document: null,
    pages: [],
    fonts: [],
    textSample: null,
    analysis: analysisMeta(options.startedAt, { ...PAGE_LIMITS }, null),
  };
}

/** Parcourt le document une seule fois et produit l'instantané PdfFacts. */
export async function collectFacts(
  doc: PDFDocumentProxy,
  options: CollectOptions,
): Promise<PdfFacts> {
  const { signal, onPageProgress } = options;
  const pageLimits = options.pageLimits ?? { ...PAGE_LIMITS };
  const timeoutMs = options.pageTimeoutMs ?? TIMEOUTS.page;

  const document = await collectDocumentFacts(doc, timeoutMs);
  const total = doc.numPages;
  const pages: PageFacts[] = [];
  const fonts = new Map<string, FontFacts>();
  let textSample: PdfFacts['textSample'] = null;
  let interruptedAtPage: number | null = null;

  for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
    throwIfAborted(signal);
    if (interruptedAtPage !== null) {
      pages.push(emptyPage(pageNumber, null));
      continue;
    }

    let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>>;
    try {
      page = await withTimeout(doc.getPage(pageNumber), timeoutMs);
    } catch (error) {
      throwIfAborted(signal);
      if (error instanceof TimeoutError) {
        interruptedAtPage = pageNumber;
        pages.push(emptyPage(pageNumber, null));
      } else {
        pages.push(emptyPage(pageNumber, false));
      }
      onPageProgress?.(pageNumber, total);
      continue;
    }

    try {
      const collected = await collectPageFacts(page, {
        text: pageNumber <= pageLimits.text,
        content: pageNumber <= pageLimits.content,
        timeoutMs,
      });
      pages.push(collected.facts);
      for (const font of collected.fonts) mergeFont(fonts, font, pageNumber);
      if (!textSample && collected.excerpt && collected.excerpt.length >= MIN_EXCERPT_LENGTH) {
        textSample = { pageNumber, excerpt: collected.excerpt };
      }
      if (collected.timedOut) interruptedAtPage = pageNumber;
    } finally {
      // Libère immédiatement les objets de la page (images décodées, listes d'opérateurs).
      page.cleanup();
    }
    onPageProgress?.(pageNumber, total);
  }

  return {
    file: options.file,
    raw: options.raw,
    access: 'opened',
    openError: null,
    passwordUsed: options.passwordUsed,
    document,
    pages,
    fonts: [...fonts.values()],
    textSample,
    analysis: analysisMeta(options.startedAt, pageLimits, interruptedAtPage),
  };
}
