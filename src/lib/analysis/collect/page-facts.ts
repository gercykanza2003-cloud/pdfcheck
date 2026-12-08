import { AnnotationMode, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { TimeoutError, withTimeout } from '../pdfjs/timeout';
import type { PageContentFacts, PageFacts, PageOperation, StructureFacts } from '../types';
import { readAnnotations } from './annotations';
import { summarizeOperators, toImageUse } from './operators';
import { cleanText, entriesOf, isRecord, uniqueLimited } from './shared';
import { summarizeTextItems } from './text';

const OBJECT_RESOLUTION_TIMEOUT_MS = 3000;

export interface FontDescriptor {
  id: string;
  rawName: string;
  type: string | null;
  embedded: boolean;
  isType3: boolean;
}

export interface PageCollectOptions {
  /** Analyser texte, liens, structure et actions de la page. */
  text: boolean;
  /** Analyser le contenu graphique (polices, images, dessins). */
  content: boolean;
  timeoutMs: number;
}

export interface CollectedPage {
  facts: PageFacts;
  fonts: FontDescriptor[];
  excerpt: string | null;
  /** Une opération a dépassé son délai : le worker PDF.js est occupé, l'analyse doit s'arrêter. */
  timedOut: boolean;
}

function readStructure(tree: unknown): StructureFacts | null {
  if (!isRecord(tree)) return null;
  let figureCount = 0;
  let figuresWithoutAlt = 0;
  const languages: string[] = [];
  const visit = (node: unknown, depth: number) => {
    if (!isRecord(node) || depth > 256) return;
    if (node.role === 'Figure') {
      figureCount++;
      if (!cleanText(node.alt)) figuresWithoutAlt++;
    }
    const lang = cleanText(node.lang);
    if (lang) languages.push(lang);
    if (Array.isArray(node.children)) {
      for (const child of node.children) visit(child, depth + 1);
    }
  };
  visit(tree, 0);
  return { figureCount, figuresWithoutAlt, languages: uniqueLimited(languages, 10) };
}

/** Attend la résolution d'un objet partagé PDF.js (police, image), avec délai maximal. */
function resolveObject(objects: PDFPageProxy['commonObjs'], id: string): Promise<unknown> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), OBJECT_RESOLUTION_TIMEOUT_MS);
    try {
      objects.get(id, (data: unknown) => {
        clearTimeout(timer);
        resolve(data);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

async function describeFont(page: PDFPageProxy, id: string): Promise<FontDescriptor | null> {
  const font = await resolveObject(page.commonObjs, id);
  if (!isRecord(font) || typeof font.loadedName !== 'string') return null;
  return {
    id,
    rawName:
      cleanText(font.name) ?? cleanText(font.fallbackName) ?? cleanText(font.loadedName) ?? id,
    type: cleanText(font.type),
    embedded: font.missingFile !== true,
    isType3: font.isType3Font === true,
  };
}

/** Page dont PDF.js n'a pas pu lire la structure, ou non analysée (lisibilité inconnue : `null`). */
export function emptyPage(pageNumber: number, readable: boolean | null): PageFacts {
  const all: PageOperation[] = ['text', 'content', 'annotations', 'structure', 'javascript'];
  return {
    pageNumber,
    readable,
    width: 0,
    height: 0,
    rotation: 0,
    text: null,
    content: null,
    annotations: null,
    structure: null,
    javascriptEvents: null,
    skipped: readable === null ? all : [],
    failures: readable === false ? all : [],
  };
}

/**
 * Analyse une page. Chaque opération PDF.js est isolée et bornée dans le temps : un échec rend la
 * donnée « inconnue » (consignée dans `failures`), jamais « absente ».
 */
export async function collectPageFacts(
  page: PDFPageProxy,
  options: PageCollectOptions,
): Promise<CollectedPage> {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = page.view;
  const userUnit = page.userUnit > 0 ? page.userUnit : 1;
  const failures: PageOperation[] = [];
  const skipped: PageOperation[] = [];
  let timedOut = false;

  const attempt = async <T>(
    operation: PageOperation,
    call: () => Promise<T>,
  ): Promise<T | null> => {
    try {
      return await withTimeout(call(), options.timeoutMs);
    } catch (error) {
      failures.push(operation);
      if (error instanceof TimeoutError) timedOut = true;
      return null;
    }
  };

  const facts: PageFacts = {
    pageNumber: page.pageNumber,
    readable: true,
    width: Math.round(Math.abs(x2 - x1) * userUnit * 100) / 100,
    height: Math.round(Math.abs(y2 - y1) * userUnit * 100) / 100,
    rotation: ((page.rotate % 360) + 360) % 360,
    text: null,
    content: null,
    annotations: null,
    structure: null,
    javascriptEvents: null,
    skipped,
    failures,
  };
  let excerpt: string | null = null;
  let fonts: FontDescriptor[] = [];

  if (options.text) {
    const textContent = await attempt('text', () => page.getTextContent());
    if (textContent) {
      const extracted = summarizeTextItems(textContent.items);
      facts.text = extracted.facts;
      excerpt = extracted.excerpt || null;
    }
    // Après un dépassement de délai, le worker est occupé : les opérations suivantes sont
    // consignées comme non effectuées plutôt que tentées.
    const steps: Array<[PageOperation, () => Promise<void>]> = [
      [
        'annotations',
        async () => {
          const annotations = await attempt('annotations', () => page.getAnnotations());
          if (annotations) facts.annotations = readAnnotations(annotations);
        },
      ],
      [
        'structure',
        async () => {
          const tree = await attempt('structure', () => page.getStructTree());
          if (!failures.includes('structure')) facts.structure = readStructure(tree);
        },
      ],
      [
        'javascript',
        async () => {
          const actions = await attempt('javascript', () => page.getJSActions());
          if (!failures.includes('javascript')) {
            facts.javascriptEvents = entriesOf(actions).map(([event]) => event);
          }
        },
      ],
    ];
    for (const [operation, step] of steps) {
      if (timedOut) failures.push(operation);
      else await step();
    }
  } else {
    skipped.push('text', 'annotations', 'structure', 'javascript');
  }

  if (options.content && !timedOut) {
    const operatorList = await attempt('content', () =>
      page.getOperatorList({ annotationMode: AnnotationMode.DISABLE }),
    );
    if (operatorList) {
      const summary = summarizeOperators(operatorList.fnArray, operatorList.argsArray, userUnit);
      const images = [...summary.images];
      for (const repeated of summary.repeatedImages) {
        const image = await resolveObject(page.objs, repeated.objectId);
        if (!isRecord(image)) continue;
        for (const transform of repeated.transforms) {
          const use = toImageUse(image.width, image.height, transform, userUnit);
          if (use) images.push(use);
        }
      }
      fonts = (await Promise.all(summary.fontIds.map((id) => describeFont(page, id)))).filter(
        (font): font is FontDescriptor => font !== null,
      );
      const content: PageContentFacts = {
        fontIds: fonts.map((font) => font.id),
        images,
        vectorPaintCount: summary.vectorPaintCount,
      };
      facts.content = content;
    }
  } else if (!options.content) {
    skipped.push('content');
  } else {
    failures.push('content');
  }

  return { facts, fonts, excerpt, timedOut };
}
