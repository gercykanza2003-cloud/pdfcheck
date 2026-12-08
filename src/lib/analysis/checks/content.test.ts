import { describe, expect, it } from 'vitest';
import { makeAnnotations, makeFacts, makePage } from '@/test/factories';
import { classifyTextlessPage, contentChecks } from './content';
import { plain, runCheck, severities } from './test-utils';

const run = (id: string, facts = makeFacts()) => runCheck(contentChecks, id, facts);
const noText = { charCount: 0, wordCount: 0, unmappedCharCount: 0, urls: [] };
const fullPageImage = {
  pixelWidth: 2480,
  pixelHeight: 3508,
  displayWidth: 595,
  displayHeight: 842,
  effectivePpi: 300,
};

describe('extraction du texte', () => {
  it('rapporte les mots extraits avec un extrait', () => {
    const facts = makeFacts({ textSample: { pageNumber: 1, excerpt: 'Bonjour' } });
    const [finding] = run('content.text-extraction', facts);
    expect(finding?.severity).toBe('pass');
    expect(plain(finding?.message)).toContain('200 mots extraits');
    expect(finding?.excerpt).toEqual({ pageNumber: 1, text: 'Bonjour' });
  });

  it('signale un texte mal encodé', () => {
    const facts = makeFacts({
      pages: [
        makePage(1, { text: { charCount: 500, wordCount: 80, unmappedCharCount: 200, urls: [] } }),
      ],
    });
    expect(severities(run('content.text-extraction', facts))).toEqual(['warning']);
  });

  it('marque comme non vérifiées les pages en échec', () => {
    const facts = makeFacts({
      pages: [makePage(1), makePage(2, { text: null, failures: ['text'] })],
    });
    expect(severities(run('content.text-extraction', facts))).toEqual(['unverified', 'pass']);
  });

  it('ne conclut pas si le texte n’a pu être lu sur aucune page', () => {
    const facts = makeFacts({ pages: [makePage(1, { text: null, failures: ['text'] })] });
    expect(severities(run('content.text-extraction', facts))).toEqual(['unverified']);
  });
});

describe('pages sans texte extractible', () => {
  it('ne considère pas une page sans texte isolée comme une anomalie', () => {
    const facts = makeFacts({
      pages: [
        makePage(1),
        makePage(2, { text: noText, content: { fontIds: [], images: [], vectorPaintCount: 0 } }),
      ],
    });
    const [finding] = run('content.pages-without-text', facts);
    expect(finding?.severity).toBe('info');
    expect(finding?.pages).toEqual([2]);
    expect(finding?.details).toEqual(['Page vide : page 2']);
  });

  it('signale un document entièrement numérisé, sans le déclarer invalide', () => {
    const scanned = (n: number) =>
      makePage(n, {
        text: noText,
        content: { fontIds: [], images: [fullPageImage], vectorPaintCount: 0 },
      });
    const [finding] = run(
      'content.pages-without-text',
      makeFacts({ pages: [scanned(1), scanned(2)] }),
    );
    expect(finding?.severity).toBe('warning');
    expect(finding?.title).toContain('probablement numérisé');
    expect(finding?.message).toContain('valide et lisible');
  });

  it('classe la nature des pages sans texte', () => {
    expect(
      classifyTextlessPage(
        makePage(1, {
          text: noText,
          content: { fontIds: [], images: [fullPageImage], vectorPaintCount: 0 },
        }),
      ),
    ).toBe('image');
    expect(
      classifyTextlessPage(
        makePage(1, { text: noText, content: { fontIds: [], images: [], vectorPaintCount: 12 } }),
      ),
    ).toBe('graphics');
    expect(
      classifyTextlessPage(
        makePage(1, { text: noText, content: { fontIds: [], images: [], vectorPaintCount: 0 } }),
      ),
    ).toBe('blank');
    expect(
      classifyTextlessPage(makePage(1, { text: noText, content: null, skipped: ['content'] })),
    ).toBe('unknown');
  });
});

describe('liens', () => {
  it('signale l’absence de lien comme une information vérifiée', () => {
    expect(run('content.links')[0]).toMatchObject({
      severity: 'info',
      title: 'Aucun lien cliquable',
    });
  });

  it('dénombre les liens par nature et repère les adresses non cliquables', () => {
    const facts = makeFacts({
      pages: [
        makePage(1, {
          text: {
            charCount: 100,
            wordCount: 20,
            unmappedCharCount: 0,
            urls: ['https://www.exemple.fr', 'www.autre.fr/page'],
          },
          annotations: makeAnnotations({
            total: 4,
            links: {
              web: ['https://exemple.fr/'],
              email: ['a@b.fr'],
              internal: 1,
              unsafe: ['file:///x'],
              withoutTarget: 1,
            },
          }),
        }),
      ],
    });
    const findings = run('content.links', facts);
    expect(severities(findings)).toEqual(['warning', 'warning', 'info', 'info']);
    expect(plain(findings[2]?.message)).toContain(
      '1 lien web vers 1 domaine, 1 lien interne, 1 adresse e-mail',
    );
    expect(findings[3]?.details).toEqual(['www.autre.fr/page']);
  });
});
