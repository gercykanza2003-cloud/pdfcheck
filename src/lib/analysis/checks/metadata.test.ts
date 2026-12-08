import { describe, expect, it } from 'vitest';
import { makeFacts } from '@/test/factories';
import { metadataChecks } from './metadata';
import { runCheck, severities } from './test-utils';

const run = (id: string, facts = makeFacts()) => runCheck(metadataChecks, id, facts);
const noMetadata = makeFacts({
  document: {
    info: {
      title: null,
      author: null,
      creationDate: null,
      modificationDate: null,
      creationDateRaw: null,
      modificationDateRaw: null,
      fields: [],
    },
    xmp: { present: false, title: null, creators: [], languages: [] },
  },
});

describe('présence des métadonnées', () => {
  it('liste les champs présents', () => {
    const [finding] = run('metadata.presence');
    expect(finding?.severity).toBe('pass');
    expect(finding?.message).toContain('titre, auteur, date de création et date de modification');
  });

  it('avertit en l’absence totale de métadonnées', () => {
    expect(severities(run('metadata.presence', noMetadata))).toEqual(['warning']);
  });

  it('ne conclut pas si les métadonnées sont illisibles (erreur PDF.js)', () => {
    const facts = makeFacts({ document: { unavailable: ['metadata'] } });
    for (const id of ['metadata.presence', 'metadata.title', 'metadata.author']) {
      const [finding] = run(id, facts);
      expect(finding?.severity, id).toBe('unverified');
      expect(finding?.message).toContain('PDF.js n’a pas pu lire les métadonnées');
    }
  });
});

describe('titre et auteur', () => {
  it('trouve le titre dans le XMP à défaut du dictionnaire', () => {
    const facts = makeFacts({ document: { info: { title: null }, xmp: { title: 'Titre XMP' } } });
    expect(run('metadata.title', facts)[0]?.message).toBe('« Titre XMP » (métadonnées XMP).');
  });

  it('avertit en l’absence de titre', () => {
    expect(severities(run('metadata.title', noMetadata))).toEqual(['warning']);
  });

  it('trouve l’auteur dans le XMP et ne traite pas son absence comme une anomalie', () => {
    const xmpAuthor = makeFacts({
      document: { info: { author: null }, xmp: { creators: ['Alice Martin'] } },
    });
    expect(run('metadata.author', xmpAuthor)[0]?.message).toContain(
      '« Alice Martin » (métadonnées XMP)',
    );
    expect(severities(run('metadata.author', noMetadata))).toEqual(['info']);
  });
});

describe('dates et cohérence XMP', () => {
  it('détecte des dates incohérentes ou mal formées', () => {
    const inverted = makeFacts({
      document: {
        info: {
          creationDate: '2026-02-01T00:00:00.000Z',
          modificationDate: '2026-01-01T00:00:00.000Z',
        },
      },
    });
    expect(run('metadata.dates', inverted)[0]?.title).toBe('Dates incohérentes');
    const malformed = makeFacts({
      document: { info: { creationDate: null, creationDateRaw: 'lundi' } },
    });
    expect(run('metadata.dates', malformed)[0]?.title).toBe('Date mal formée');
  });

  it('signale des titres divergents', () => {
    const facts = makeFacts({ document: { info: { title: 'A' }, xmp: { title: 'B' } } });
    expect(run('metadata.xmp', facts)[0]?.title).toBe('Métadonnées divergentes');
  });
});
