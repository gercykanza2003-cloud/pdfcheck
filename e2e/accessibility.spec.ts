import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { GUIDES, guidePath } from '../src/content/guides';
import { buildRichPdf } from '../src/test/pdf-fixtures';
import {
  pdfFile,
  dropFiles,
  dropZone,
  openPage,
  selectPdf,
  test,
  startAnalysis,
  expect,
} from './helpers';

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name);

/** Audit automatique WCAG 2.2 AA (règles automatisables) : aucune violation grave ou critique tolérée. */
async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const blocking = results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${violation.id} : ${violation.help} (${violation.nodes.length})`);
  expect(blocking).toEqual([]);
}

test.use({ reducedMotion: 'reduce' });

test('la page d’accueil respecte les WCAG 2.2 AA', async ({ page }) => {
  await openPage(page, '/');
  await expectAccessible(page);
});

test('le rapport respecte les WCAG 2.2 AA', async ({ page }) => {
  await openPage(page, '/');
  await selectPdf(page, pdfFile('a11y.pdf', await buildRichPdf()));
  await startAnalysis(page);
  await page.waitForURL('**/rapport');
  await page.getByRole('heading', { name: 'Synthèse du diagnostic' }).waitFor();
  // Grille de calcul dépliée : son tableau est audité lui aussi.
  await page.getByRole('link', { name: 'Voir la grille de calcul' }).click();
  await page.getByRole('table', { name: 'Grille de calcul du score de diagnostic' }).waitFor();
  await expectAccessible(page);
});

test.describe('états de l’interface', () => {
  test('fichier sélectionné', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, pdfFile('selection.pdf', await buildRichPdf()));
    await expect(page.getByText('Prêt pour l’analyse')).toBeVisible();
    await expectAccessible(page);
  });

  test('message d’erreur (fichier refusé)', async ({ page }) => {
    await openPage(page, '/');
    await dropFiles(dropZone(page), [pdfFile('faux.pdf', Buffer.from('texte brut'))]);
    await expect(
      page.getByRole('alert').filter({ hasText: 'Ce fichier n’est pas un PDF' }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test('demande de mot de passe pendant l’analyse', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await startAnalysis(page);
    await expect(page.getByPlaceholder('Mot de passe du document')).toBeVisible();
    await expectAccessible(page);
  });

  test('rapport partiel d’un document protégé, filtres appliqués', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await startAnalysis(page);
    await page.getByRole('button', { name: 'Continuer sans mot de passe' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByText(/contrôles non vérifiés pour la même raison/)).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: /^Informations/ }).click();
    await page.getByLabel('Domaine').selectOption({ label: 'Sécurité' });
    await expectAccessible(page);
  });
});

test.describe('navigation au clavier', () => {
  test.skip(({ isMobile }) => isMobile, 'Clavier physique : ordinateur');

  test('le lien d’évitement mène au contenu principal', async ({ page }) => {
    await openPage(page, '/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Aller au contenu principal' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#contenu$/);
  });

  test('le focus est visible et les commandes du rapport s’utilisent au clavier', async ({
    page,
  }) => {
    await openPage(page, '/');
    await selectPdf(page, pdfFile('clavier.pdf', await buildRichPdf()));
    await startAnalysis(page);
    await page.waitForURL('**/rapport');

    const download = page.getByRole('button', { name: 'Télécharger mon rapport' });
    await download.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(download).toBeFocused();
    const outline = await download.evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    expect(outline.style, 'contour de focus visible').not.toBe('none');
    expect(outline.width).toBeGreaterThan(0);

    const warnings = page.getByRole('button', { name: /^Avertissements/ });
    await warnings.focus();
    await page.keyboard.press('Space');
    await expect(warnings).toHaveAttribute('aria-pressed', 'true');

    const grid = page.locator('#grille-details > summary');
    await grid.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('table', { name: 'Grille de calcul du score de diagnostic' }),
    ).toBeVisible();
  });

  test('le formulaire de mot de passe s’utilise entièrement au clavier', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await startAnalysis(page);
    const password = page.getByPlaceholder('Mot de passe du document');
    await expect(password).toBeFocused();
    await page.keyboard.type('pdfcheck');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Protégé par un mot de passe d’ouverture')).toBeVisible();
  });
});

for (const pagePath of [
  '/mentions-legales',
  '/confidentialite',
  '/conditions',
  '/analyser-un-pdf-en-ligne',
  '/guides',
  ...GUIDES.map((guide) => guidePath(guide.slug)),
  '/page-inexistante',
]) {
  test(`la page ${pagePath} respecte les WCAG 2.2 AA`, async ({ page, consoleGuard }) => {
    consoleGuard.allow(/status of 404/);
    await openPage(page, pagePath);
    await expectAccessible(page);
  });
}
