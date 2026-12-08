import { describe, expect, it } from 'vitest';
import { makeFacts, makeFont, makePage } from '@/test/factories';
import { fontChecks } from './fonts';
import { imageChecks } from './images';
import { runCheck, severities } from './test-utils';

const image = (effectivePpi: number, side = 200) => ({
  pixelWidth: Math.round((effectivePpi * side) / 72),
  pixelHeight: Math.round((effectivePpi * side) / 72),
  displayWidth: side,
  displayHeight: side,
  effectivePpi,
});

describe('polices', () => {
  it('liste les polices non incorporées', () => {
    const facts = makeFacts({
      fonts: [makeFont({ id: 'a', name: 'Arial', embedded: false, pages: [1, 2] })],
    });
    const [finding] = runCheck(fontChecks, 'fonts.embedding', facts);
    expect(finding).toMatchObject({ severity: 'warning', details: ['Arial'], pages: [1, 2] });
  });

  it('n’est pas vérifié si aucun contenu graphique n’a pu être analysé', () => {
    const facts = makeFacts({ pages: [makePage(1, { content: null, failures: ['content'] })] });
    expect(severities(runCheck(fontChecks, 'fonts.embedding', facts))).toEqual(['unverified']);
  });
});

describe('images', () => {
  it('signale les images en basse résolution avec leurs pages', () => {
    const facts = makeFacts({
      pages: [
        makePage(1, { content: { fontIds: [], images: [image(300)], vectorPaintCount: 0 } }),
        makePage(2, { content: { fontIds: [], images: [image(72)], vectorPaintCount: 0 } }),
      ],
    });
    expect(runCheck(imageChecks, 'images.resolution', facts)[0]).toMatchObject({
      severity: 'warning',
      pages: [2],
    });
  });

  it('ignore les pictogrammes', () => {
    const facts = makeFacts({
      pages: [
        makePage(1, { content: { fontIds: [], images: [image(40, 20)], vectorPaintCount: 0 } }),
      ],
    });
    expect(runCheck(imageChecks, 'images.resolution', facts)).toEqual([]);
  });
});
