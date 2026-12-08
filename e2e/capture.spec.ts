/**
 * Capture d'écran d'un vrai rapport, publiée sur la page « Analyser un PDF en ligne »
 * (src/assets/exemple-rapport-pdfcheck-<largeur>.webp, en 1200 et 800 px pour le `srcset`). Le document analysé est généré par
 * src/test/pdf-fixtures.ts : aucune donnée réelle. Ne tourne que sur demande, après `pnpm build`, et
 * à relancer quand l'apparence du rapport change :
 *   CAPTURE_SCREENSHOTS=1 pnpm exec playwright test e2e/capture.spec.ts --project desktop --trace off
 * puis `pnpm build` pour publier la nouvelle image.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildRichPdf } from '../src/test/pdf-fixtures';
import { expect, openPage, pdfFile, selectPdf, startAnalysis, test } from './helpers';

const WIDTH = 1200;
/** Largeurs publiées : la capture elle-même, et une version réduite pour les écrans étroits. */
const OUTPUT_WIDTHS = [1200, 800] as const;
const output = (width: number) => `src/assets/exemple-rapport-pdfcheck-${width}.webp`;

test.describe('capture du rapport d’exemple', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      !process.env.CAPTURE_SCREENSHOTS || testInfo.project.name !== 'desktop',
      'Capture à la demande (CAPTURE_SCREENSHOTS=1), projet desktop',
    );
  });

  test('rapport d’un document de démonstration', async ({ page }) => {
    await page.setViewportSize({ width: WIDTH, height: 1400 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openPage(page, '/analyser-un-pdf-en-ligne');
    await selectPdf(page, pdfFile('document-de-demonstration.pdf', await buildRichPdf()));
    await startAnalysis(page);
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'document-de-demonstration.pdf',
    );
    await page.evaluate(() => document.fonts.ready);

    // Du haut du rapport jusqu'au bas de la synthèse (score et compteurs).
    const top = await page
      .locator('main')
      .evaluate((main) => main.getBoundingClientRect().top + window.scrollY);
    const summary = await page.locator('section[aria-labelledby="summary-title"]').boundingBox();
    if (!summary) throw new Error('Synthèse introuvable');
    const bottom = Math.ceil(summary.y + summary.height + 32);
    const png = await page.screenshot({
      type: 'png',
      clip: { x: 0, y: top, width: WIDTH, height: bottom - top },
    });
    // Redimensionnement et encodage WebP par le navigateur lui-même : aucune dépendance d'image.
    for (const width of OUTPUT_WIDTHS) {
      const webp = await page.evaluate(
        async ({ base64, width }) => {
          const image = new Image();
          image.src = `data:image/png;base64,${base64}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = Math.round((image.naturalHeight * width) / image.naturalWidth);
          const context = canvas.getContext('2d');
          if (!context) return '';
          context.imageSmoothingQuality = 'high';
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/webp', 0.82).split(',')[1] ?? '';
        },
        { base64: png.toString('base64'), width },
      );
      expect(webp.length).toBeGreaterThan(1000);
      await writeFile(
        path.join(import.meta.dirname, '..', output(width)),
        Buffer.from(webp, 'base64'),
      );
    }
  });
});
