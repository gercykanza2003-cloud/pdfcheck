import { describe, expect, it } from 'vitest';
import { extractUrls, summarizeTextItems } from './text';

describe('extraction du texte', () => {
  it('compte caractères et mots, et produit un extrait normalisé', () => {
    const { facts, excerpt } = summarizeTextItems([
      { str: 'Bonjour le monde,', hasEOL: true },
      { str: 'l’analyse est locale.', hasEOL: false },
      { type: 'beginMarkedContent' },
    ]);
    // « l’analyse » compte pour un mot : l’apostrophe relie les deux parties.
    expect(facts.wordCount).toBe(6);
    expect(facts.charCount).toBe('Bonjourlemonde,l’analyseestlocale.'.length);
    expect(facts.unmappedCharCount).toBe(0);
    expect(excerpt).toBe('Bonjour le monde, l’analyse est locale.');
  });

  it('repère les caractères sans correspondance Unicode', () => {
    const { facts } = summarizeTextItems([{ str: 'ab�', hasEOL: false }]);
    expect(facts.unmappedCharCount).toBe(2);
  });

  it('extrait les adresses web sans la ponctuation finale', () => {
    expect(
      extractUrls('Voir https://exemple.fr/doc, puis www.site.org. Fin (https://a.io/x).'),
    ).toEqual(['https://exemple.fr/doc', 'www.site.org', 'https://a.io/x']);
  });

  it('gère une page vide', () => {
    expect(summarizeTextItems([])).toEqual({
      facts: { charCount: 0, wordCount: 0, unmappedCharCount: 0, urls: [] },
      excerpt: '',
    });
  });
});
