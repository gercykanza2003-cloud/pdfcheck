import path from 'node:path';
import type { Page } from '@playwright/test';
import { openPage, test, expect } from './helpers';
import { buildRichPdf } from '../src/test/pdf-fixtures';
import { inspectPdf } from '../src/test/pdf-inspect';

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name);

/** Surveille les requêtes et la console : aucune donnée ne doit sortir, aucune violation CSP. */
function watch(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const external: string[] = [];
  const uploads: string[] = [];
  const problems: string[] = [];
  const logs: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin && url.protocol !== 'blob:' && url.protocol !== 'data:') {
      external.push(request.url());
    }
    if (['POST', 'PUT', 'PATCH'].includes(request.method())) uploads.push(request.url());
  });
  page.on('console', (message) => {
    logs.push(message.text());
    if (message.type() === 'error' || /Content Security Policy/i.test(message.text())) {
      problems.push(message.text());
    }
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return { external, uploads, problems, logs };
}

async function selectPdf(page: Page, file: string | { name: string; buffer: Buffer }) {
  const input = page.locator('input[type="file"]');
  if (typeof file === 'string') await input.setInputFiles(file);
  else
    await input.setInputFiles({
      name: file.name,
      mimeType: 'application/pdf',
      buffer: file.buffer,
    });
}

async function analyzeRich(page: Page, name: string) {
  await openPage(page, '/');
  await selectPdf(page, { name, buffer: Buffer.from(await buildRichPdf()) });
  await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
  await page.waitForURL('**/rapport');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('page d’accueil', () => {
  test('présente le service, les contrôles et les liens légaux', async ({ page }) => {
    await openPage(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Analysez vos PDF en quelques secondes',
    );
    await expect(page.getByRole('button', { name: 'Analyser mon PDF' })).toBeVisible();
    await expect(page.locator('#controles')).toContainText('contrôles');
    await expect(page.locator('#avantages')).toBeVisible();
    await expect(page.locator('#faq details')).toHaveCount(10);
    const footer = page.locator('footer');
    for (const label of ['Mentions légales', 'Confidentialité', 'Conditions d’utilisation']) {
      await expect(footer.getByRole('link', { name: label })).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
  });

  test('refuse un fichier qui n’est pas un PDF, en nommant son type réel', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, { name: 'faux.pdf', buffer: Buffer.from('Ceci est un fichier texte.') });
    const alert = page.getByRole('alert').filter({ hasText: 'Ce fichier n’est pas un PDF' });
    await expect(alert).toContainText('un fichier texte');

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    await selectPdf(page, { name: 'photo.pdf', buffer: png });
    await expect(alert).toContainText('une image PNG');
  });
});

test.describe('rapport', () => {
  test('analyse un PDF localement, sans aucun envoi, et affiche le rapport', async ({
    page,
    baseURL,
  }) => {
    const monitor = watch(page, baseURL ?? 'http://localhost:4173');
    await openPage(page, '/');
    await selectPdf(page, { name: 'rapport-test.pdf', buffer: Buffer.from(await buildRichPdf()) });
    await expect(page.getByText('rapport-test.pdf')).toBeVisible();
    await expect(page.getByText('Prêt pour l’analyse')).toBeVisible();
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    await page.waitForURL('**/rapport');

    // Nom, taille, pages, score et compteurs.
    await expect(page.getByRole('heading', { level: 1 })).toContainText('rapport-test.pdf');
    const keyFacts = page.locator('dl').first();
    await expect(keyFacts).toContainText('Taille');
    await expect(keyFacts).toContainText('Pages3');
    await expect(keyFacts).toContainText('Analysé le');
    const summary = page.getByRole('region', { name: 'Synthèse du diagnostic' });
    await expect(summary).toContainText('Score de diagnostic');
    await expect(summary).toContainText('Ce n’est ni un score officiel de conformité');
    for (const counter of [
      'Contrôles réussis',
      'Avertissements',
      'Problèmes détectés',
      'Non vérifiés',
    ]) {
      await expect(summary.getByText(counter, { exact: true })).toBeVisible();
    }

    // Trois catégories de résultats ; chaque résultat : contrôle, statut, explication, recommandation.
    for (const group of ['Problèmes détectés', 'Avertissements', 'Informations']) {
      await expect(
        page.getByRole('heading', { level: 3, name: new RegExp(`^${group}`) }),
      ).toBeVisible();
    }
    const javascript = page.getByRole('article', { name: 'Code JavaScript intégré' });
    await expect(javascript).toContainText('Avertissement');
    await expect(javascript).toContainText('Le document contient du code JavaScript');
    await expect(javascript).toContainText('Recommandation');
    for (const control of [
      'Fichiers joints',
      'Incorporation des polices',
      'Résolution effective des images',
    ]) {
      await expect(page.getByRole('heading', { level: 4, name: control })).toBeVisible();
    }
    await expect(page.getByText('Format PDF vérifié')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Limites du diagnostic' })).toBeVisible();
    await expect(page.getByText('Aucune attestation de conformité')).toBeVisible();
    await expectNoHorizontalScroll(page);

    expect(monitor.external, 'aucune requête vers un domaine tiers').toEqual([]);
    expect(monitor.uploads, 'aucun envoi de données').toEqual([]);
    expect(monitor.problems, 'aucune erreur ni violation CSP').toEqual([]);
    expect(monitor.logs.join('\n'), 'aucune donnée du document dans la console').not.toContain(
      'rapport-test',
    );
    // Rien n'est conservé dans le navigateur : ni stockage local, ni base, ni cache.
    const stored = await page.evaluate(async () => ({
      localStorage: localStorage.length,
      sessionStorage: sessionStorage.length,
      indexedDB: (await indexedDB.databases()).length,
      caches: (await caches.keys()).length,
    }));
    expect(stored).toEqual({ localStorage: 0, sessionStorage: 0, indexedDB: 0, caches: 0 });
  });

  test('détaille la grille de calcul du score', async ({ page }) => {
    await analyzeRich(page, 'grille.pdf');
    await page.getByRole('link', { name: 'Voir la grille de calcul' }).click();
    const grid = page.getByRole('table', { name: 'Grille de calcul du score de diagnostic' });
    await expect(grid).toBeVisible();
    await expect(grid.getByRole('row', { name: /Code JavaScript intégré/ })).toContainText('−15');
    await expect(grid).toContainText('Total des points retirés');
    await expect(page.getByText(/^100 − \d+ = score de diagnostic \d+\/100\.$/)).toBeVisible();
  });

  test('filtre les résultats par catégorie et par domaine', async ({ page }) => {
    await analyzeRich(page, 'filtre.pdf');
    const informations = page.getByRole('heading', { level: 3, name: /^Informations/ });
    await page.getByRole('button', { name: /^Avertissements/ }).click();
    await expect(page.getByRole('heading', { name: 'Code JavaScript intégré' })).toBeVisible();
    await expect(informations).toBeHidden();

    await page.getByRole('button', { name: /^Informations/ }).click();
    await expect(informations).toBeVisible();
    await expect(page.getByText('Aucune protection par mot de passe')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Code JavaScript intégré' })).toBeHidden();

    await page.getByRole('button', { name: /^Tous/ }).click();
    await page.getByLabel('Domaine').selectOption({ label: 'Images' });
    await expect(
      page.getByRole('heading', { name: 'Résolution effective des images' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Code JavaScript intégré' })).toBeHidden();
  });

  test('télécharge un rapport PDF complet, sans extrait du document', async ({ page, baseURL }) => {
    const monitor = watch(page, baseURL ?? 'http://localhost:4173');
    await analyzeRich(page, 'telechargement.pdf');
    // L'extrait affiché à l'écran ne doit jamais se retrouver dans le fichier téléchargé.
    const excerpt = await page.locator('figure blockquote').first().textContent();
    const sample = (excerpt ?? '').replace(/[«»]/g, '').trim();
    expect(sample.length).toBeGreaterThan(5);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Télécharger mon rapport' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
      /^pdfcheck-telechargement-\d{4}-\d{2}-\d{2}\.pdf$/,
    );
    const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    const { pages, outline } = await inspectPdf(new Uint8Array(bytes));
    const text = pages.join('\n').replace(/\s+/g, ' ');
    for (const expected of [
      'Rapport de diagnostic',
      'telechargement.pdf',
      'Généré le',
      'Synthèse',
      'Avertissements',
      'Code JavaScript intégré',
      'RECOMMANDATION',
      'Contrôles effectués et grille de calcul',
      'Limites du diagnostic',
    ]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain(sample);
    expect(outline).toContain('Limites du diagnostic');
    expect(monitor.external).toEqual([]);
    expect(monitor.uploads).toEqual([]);
    expect(monitor.problems).toEqual([]);
  });

  test('exporte les résultats au format JSON, sans extrait du document', async ({ page }) => {
    await analyzeRich(page, 'export.pdf');
    const excerpt = (await page.locator('figure blockquote').first().textContent()) ?? '';
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Exporter en JSON' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^pdfcheck-export-\d{4}-\d{2}-\d{2}\.json$/);
    const content = Buffer.concat(await (await download.createReadStream()).toArray()).toString(
      'utf8',
    );
    const report = JSON.parse(content);
    expect(report.schemaVersion).toBe(3);
    expect(report.checks.length).toBeGreaterThan(0);
    expect(report.limits.length).toBeGreaterThan(0);
    expect(report.file.name).toBe('export.pdf');
    expect(report.facts.textSample).toBeNull();
    expect(content).not.toContain(excerpt.replace(/[«»]/g, '').trim());
  });

  test('relance l’analyse : un document protégé peut être déverrouillé ensuite', async ({
    page,
  }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    await page.getByRole('button', { name: 'Continuer sans mot de passe' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Analyse partielle')).toBeVisible();
    await expect(page.getByText(/contrôles non vérifiés pour la même raison/)).toBeVisible();

    await page.getByRole('button', { name: 'Relancer l’analyse' }).click();
    const password = page.getByPlaceholder('Mot de passe du document');
    await password.fill('pdfcheck');
    await page.getByRole('button', { name: 'Déverrouiller' }).click();
    await expect(page.getByText('Protégé par un mot de passe d’ouverture')).toBeVisible();
    await expect(page.getByText('Analyse partielle')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('protege-aes256.pdf');
  });

  test('« Analyser un autre document » revient à une zone de dépôt vide', async ({ page }) => {
    await analyzeRich(page, 'autre.pdf');
    await page.getByRole('button', { name: 'Analyser un autre document' }).click();
    await page.waitForURL((url) => url.pathname === '/');
    await expect(page.getByRole('button', { name: 'Parcourir mes fichiers' })).toBeVisible();
    await expect(page.getByText('autre.pdf')).toBeHidden();
  });

  test('déverrouille un PDF protégé par mot de passe', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    const password = page.getByPlaceholder('Mot de passe du document');
    await password.fill('erreur');
    await page.getByRole('button', { name: 'Déverrouiller' }).click();
    await expect(page.getByText('Mot de passe incorrect, veuillez réessayer')).toBeVisible();
    await password.fill('pdfcheck');
    await page.getByRole('button', { name: 'Déverrouiller' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Protégé par un mot de passe d’ouverture')).toBeVisible();
  });

  test('produit un rapport partiel si l’on continue sans mot de passe', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    await page.getByRole('button', { name: 'Continuer sans mot de passe' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Analyse partielle')).toBeVisible();
    await expect(page.getByText('Score non calculé')).toBeVisible();
    await expect(page.getByText('Format PDF vérifié')).toBeVisible();
    await expect(page.getByText('Contenu chiffré non analysé')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voir la grille de calcul' })).toHaveCount(0);
  });

  test('signale un chiffrement obsolète et des restrictions', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('restreint-rc4.pdf'));
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Chiffrement obsolète (RC4 128 bits)')).toBeVisible();
    await expect(
      page.getByText('Lecture par les technologies d’assistance interdite'),
    ).toBeVisible();
  });

  test('affiche un état vide explicite après rechargement du rapport', async ({ page }) => {
    await openPage(page, '/rapport');
    await expect(page.getByRole('heading', { name: 'Aucun rapport à afficher' })).toBeVisible();
  });
});

test.describe('mobile', () => {
  test('ouvre et ferme le menu de navigation', async ({ page }) => {
    test.skip(
      (page.viewportSize()?.width ?? 0) >= 768,
      'Menu réservé aux écrans de moins de 768 px',
    );
    await openPage(page, '/');
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
    const menu = page.locator('#menu-mobile');
    await expect(menu.getByRole('link', { name: 'FAQ' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });
});
