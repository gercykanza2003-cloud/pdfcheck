/**
 * Affichage du petit mobile au grand écran : aucun débordement horizontal, contenu principal visible.
 * Les largeurs sont fixées explicitement : le test ne tourne que dans le projet « desktop ».
 */
import type { Page } from '@playwright/test';
import { GUIDES, guidePath } from '../src/content/guides';
import { buildRichPdf } from '../src/test/pdf-fixtures';
import { pdfFile, openPage, selectPdf, test, startAnalysis, expect } from './helpers';

const VIEWPORTS = [
  { name: 'petit mobile', width: 320, height: 640 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablette portrait', width: 768, height: 1024 },
  { name: 'tablette paysage', width: 1024, height: 768 },
  { name: 'ordinateur', width: 1440, height: 900 },
  { name: 'grand écran', width: 1920, height: 1080 },
] as const;

const PAGES = [
  '/',
  '/analyser-un-pdf-en-ligne',
  '/guides',
  ...GUIDES.map((guide) => guidePath(guide.slug)),
  '/mentions-legales',
  '/confidentialite',
  '/rapport',
];

/** Éléments qui dépassent la largeur de la fenêtre (hors zones à défilement volontaire). */
async function overflowingElements(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return [];
    const offenders: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      if (element.closest('[tabindex="0"][role="region"]')) continue;
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.right > width + 1) {
        offenders.push(
          `${element.tagName.toLowerCase()}.${element.className.toString().slice(0, 60)} (${Math.round(box.right)} px)`,
        );
      }
    }
    return offenders.slice(0, 8);
  });
}

test.describe('affichage sur toutes les tailles d’écran', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Largeurs fixées explicitement');
  });

  for (const viewport of VIEWPORTS) {
    test(`${viewport.name} (${viewport.width} px) : pages sans débordement`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const path of PAGES) {
        await openPage(page, path);
        await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
        await expect(
          page.getByRole('link', { name: 'PDFCheck, retour à l’accueil' }),
          path,
        ).toBeVisible();
        expect(await overflowingElements(page), `débordement sur ${path}`).toEqual([]);
      }
    });

    test(`${viewport.name} (${viewport.width} px) : rapport d’un fichier au nom très long`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const longName = `${'rapport_financier_consolide_exercice_2026_version_definitive_'.repeat(2)}.pdf`;
      await openPage(page, '/');
      await selectPdf(page, pdfFile(longName, await buildRichPdf()));
      expect(await overflowingElements(page), 'débordement de la carte du fichier').toEqual([]);
      await startAnalysis(page);
      await page.waitForURL('**/rapport');
      await expect(page.getByRole('heading', { name: 'Synthèse du diagnostic' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Télécharger mon rapport' })).toBeVisible();
      expect(await overflowingElements(page), 'débordement du rapport').toEqual([]);
    });
  }
});
