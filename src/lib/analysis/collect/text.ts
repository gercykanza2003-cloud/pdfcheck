import { TEXT_EXCERPT_LENGTH } from '../constants';
import type { TextFacts } from '../types';
import { isRecord, uniqueLimited } from './shared';

const MAX_URLS_PER_PAGE = 50;
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const URL_IN_TEXT = /\b(?:https?:\/\/|www\.)[^\s<>"'`«»]+/giu;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}’'"»]+$/u;

function isUnmappedCodePoint(codePoint: number): boolean {
  return (
    codePoint === 0xfffd ||
    (codePoint >= 0xe000 && codePoint <= 0xf8ff) ||
    codePoint >= 0xf0000 ||
    codePoint < 0x20
  );
}

/** Adresses web écrites dans un texte, sans la ponctuation finale. */
export function extractUrls(text: string): string[] {
  const urls = Array.from(text.matchAll(URL_IN_TEXT), (match) =>
    match[0].replace(TRAILING_PUNCTUATION, ''),
  );
  return uniqueLimited(
    urls.filter((url) => url.length > 'www.x'.length),
    MAX_URLS_PER_PAGE,
  );
}

export interface ExtractedText {
  facts: TextFacts;
  /** Début du texte de la page, espaces normalisés (aide à vérifier la qualité de l'extraction). */
  excerpt: string;
}

/**
 * Reconstitue le texte d'une page à partir des éléments de `getTextContent()` et en calcule les
 * statistiques. PDF.js insère lui-même les espaces entre les mots ; `hasEOL` marque les fins de ligne.
 */
export function summarizeTextItems(items: readonly unknown[]): ExtractedText {
  let text = '';
  for (const item of items) {
    if (!isRecord(item) || typeof item.str !== 'string') continue;
    text += item.str;
    if (item.hasEOL === true) text += '\n';
  }

  let charCount = 0;
  let unmappedCharCount = 0;
  for (const char of text) {
    if (/\s/u.test(char)) continue;
    charCount++;
    if (isUnmappedCodePoint(char.codePointAt(0) ?? 0)) unmappedCharCount++;
  }

  const normalized = text.replace(/\s+/g, ' ').trim();
  const excerpt =
    normalized.length > TEXT_EXCERPT_LENGTH
      ? `${normalized.slice(0, TEXT_EXCERPT_LENGTH).trimEnd()}…`
      : normalized;

  return {
    facts: {
      charCount,
      wordCount: text.match(WORD)?.length ?? 0,
      unmappedCharCount,
      urls: extractUrls(text),
    },
    excerpt,
  };
}
