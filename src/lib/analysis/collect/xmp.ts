import type { XmpFacts } from '../types';
import { cleanText } from './shared';

/**
 * Lecture des propriétés Dublin Core d'un paquet XMP brut.
 * L'analyse de PDF.js concatène les listes (dc:language « fr-FRen ») : on relit donc le XML source.
 */
function decodeXml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

interface XmpItem {
  value: string;
  lang: string | null;
}

function xmpItems(xml: string, property: string): XmpItem[] {
  const element = new RegExp(`<${property}(\\s[^>]*)?(?:/>|>([\\s\\S]*?)</${property}>)`, 'i').exec(
    xml,
  );
  const attribute = new RegExp(`\\s${property}\\s*=\\s*"([^"]*)"`, 'i').exec(xml);
  if (!element) {
    const value = attribute?.[1] ? cleanText(decodeXml(attribute[1])) : null;
    return value ? [{ value, lang: null }] : [];
  }
  const inner = element[2] ?? '';
  const items = Array.from(inner.matchAll(/<rdf:li(\s[^>]*)?>([\s\S]*?)<\/rdf:li>/gi), (match) => ({
    value: cleanText(decodeXml((match[2] ?? '').replace(/<[^>]+>/g, ' '))),
    lang: /xml:lang\s*=\s*"([^"]*)"/i.exec(match[1] ?? '')?.[1] ?? null,
  })).filter((item): item is XmpItem => item.value !== null);
  if (items.length > 0) return items;
  const value = cleanText(decodeXml(inner.replace(/<[^>]+>/g, ' ')));
  return value ? [{ value, lang: null }] : [];
}

export function parseXmp(raw: string | null): XmpFacts {
  if (!raw || !/<x:xmpmeta|<rdf:RDF/i.test(raw)) {
    return { present: Boolean(raw), title: null, creators: [], languages: [] };
  }
  const titles = xmpItems(raw, 'dc:title');
  const title = titles.find((item) => item.lang === 'x-default') ?? titles[0];
  return {
    present: true,
    title: title?.value ?? null,
    creators: xmpItems(raw, 'dc:creator').map((item) => item.value),
    languages: xmpItems(raw, 'dc:language')
      .flatMap((item) => item.value.split(/[\s,;]+/))
      .filter(Boolean),
  };
}
