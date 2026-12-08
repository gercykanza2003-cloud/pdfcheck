import type { Page } from '@playwright/test';
import { MAX_FILE_SIZE } from '../src/lib/analysis/constants';
import {
  buildCorruptedPdfs,
  buildFakeDocx,
  buildMixedPdf,
  buildRichPdf,
  buildScannedPdf,
  buildSizedPdf,
  buildTextPdf,
} from '../src/test/pdf-fixtures';
import { inspectPdf } from '../src/test/pdf-inspect';
import {
  pdfFile,
  dropFiles,
  dropZone,
  openPage,
  selectPdf,
  test,
  startAnalysis,
  type TestFile,
  expect,
  expectNoWorkers,
} from './helpers';

async function analyze(page: Page, file: TestFile) {
  await openPage(page, '/');
  await selectPdf(page, file);
  await startAnalysis(page);
  await page.waitForURL('**/rapport');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(file.name);
}

const errorAlert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text });

test.describe('fichiers qui ne sont pas des PDF', () => {
  const cases: ReadonlyArray<{ name: string; bytes: Buffer; title: string; detail?: string }> = [
    { name: 'vide.pdf', bytes: Buffer.alloc(0), title: 'Ce fichier est vide' },
    {
      name: 'photo.pdf',
      bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]),
      title: 'Ce fichier n’est pas un PDF',
      detail: 'une image JPEG',
    },
    {
      name: 'contrat.pdf',
      bytes: Buffer.from(buildFakeDocx()),
      title: 'Ce fichier n’est pas un PDF',
      detail: 'un document Word (.docx)',
    },
    {
      name: 'facture.pdf',
      bytes: Buffer.from('<!DOCTYPE html><html><body>Session expirée</body></html>'),
      title: 'Ce fichier n’est pas un PDF',
      detail: 'une page web HTML',
    },
  ];
  for (const item of cases) {
    test(`refuse ${item.name} (${item.detail ?? 'fichier vide'}) avant toute analyse`, async ({
      page,
    }) => {
      const workers: string[] = [];
      page.on('worker', (worker) => workers.push(worker.url()));
      await openPage(page, '/');
      await dropFiles(dropZone(page), [pdfFile(item.name, item.bytes)]);
      const alert = errorAlert(page, item.title);
      await expect(alert).toBeVisible();
      if (item.detail) await expect(alert).toContainText(item.detail);
      await expect(dropZone(page)).not.toContainText('Prêt pour l’analyse');
      expect(workers, 'aucun moteur démarré pour un fichier refusé').toEqual([]);
    });
  }

  test('accepte un vrai PDF portant une autre extension et le signale', async ({ page }) => {
    await openPage(page, '/');
    await dropFiles(dropZone(page), [pdfFile('export.txt', await buildTextPdf(1), 'text/plain')]);
    await expect(dropZone(page)).toContainText('Prêt pour l’analyse');
    await startAnalysis(page);
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Extension de fichier inhabituelle')).toBeVisible();
    await expect(
      page.getByText('Le fichier porte l’extension « .txt » alors que son contenu est un PDF.'),
    ).toBeVisible();
  });
});

test.describe('limite de taille (20 Mo)', () => {
  test.describe.configure({ timeout: 120_000 });

  test('refuse un PDF dépassant la limite d’un octet, sans le lire', async ({ page }) => {
    const workers: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    await openPage(page, '/');
    await selectPdf(page, pdfFile('trop-gros.pdf', await buildSizedPdf(MAX_FILE_SIZE + 1)));
    await expect(errorAlert(page, 'Fichier trop volumineux')).toBeVisible();
    expect(workers).toEqual([]);
  });

  test('analyse un PDF de exactement 20 Mo et libère le moteur', async ({ page }) => {
    const file = pdfFile('limite-20-mo.pdf', await buildSizedPdf(MAX_FILE_SIZE));
    const started = Date.now();
    await analyze(page, file);
    const seconds = (Date.now() - started) / 1000;
    test
      .info()
      .annotations.push({ type: 'durée analyse 20 Mo (s)', description: seconds.toFixed(1) });
    await expect(page.locator('dl').first()).toContainText('20 Mo');
    await expect(page.locator('dl').first()).toContainText('Pages4');
    await expectNoWorkers(page);
  });
});

test.describe('fichiers endommagés', () => {
  test('rend compte d’un fichier illisible sans le confondre avec un scan', async ({ page }) => {
    const { headerOnly } = await buildCorruptedPdfs();
    await analyze(page, pdfFile('illisible.pdf', headerOnly));
    await expect(page.getByText('Analyse partielle')).toBeVisible();
    await expect(page.getByText('Score non calculé')).toBeVisible();
    await expect(page.getByText(/Document illisible/).first()).toBeVisible();
    await expect(
      page.getByText('Il ne s’agit pas d’un document numérisé', { exact: false }).first(),
    ).toBeVisible();
    await expectNoWorkers(page);
  });

  test('signale un fichier tronqué', async ({ page }) => {
    const { truncated } = await buildCorruptedPdfs();
    await analyze(page, pdfFile('tronque.pdf', truncated));
    await expect(page.getByText('Fichier probablement tronqué')).toBeVisible();
    await expectNoWorkers(page);
  });

  test('lit un fichier à la table de références cassée en le signalant', async ({ page }) => {
    const { badStartxref } = await buildCorruptedPdfs();
    await analyze(page, pdfFile('xref-casse.pdf', badStartxref));
    await expect(
      page.getByRole('heading', { level: 4, name: 'Table des références croisées' }),
    ).toBeVisible();
    await expect(page.getByText('Analyse partielle')).toBeHidden();
  });
});

test.describe('PDF numérisés et PDF texte', () => {
  test('un PDF numérisé est lisible, signalé comme sans texte, jamais comme corrompu', async ({
    page,
  }) => {
    await analyze(page, pdfFile('scan.pdf', await buildScannedPdf(3)));
    const card = page.getByRole('article', { name: 'Pages sans texte extractible' });
    await expect(card).toContainText('Aucun texte extractible : document probablement numérisé');
    await expect(card).toContainText('Recommandation');
    await expect(page.getByText('Document lisible')).toBeVisible();
    await expect(page.getByText(/Document illisible/)).toHaveCount(0);
  });

  test('un PDF texte est reconnu comme tel', async ({ page }) => {
    await analyze(page, pdfFile('texte.pdf', await buildTextPdf(3)));
    await expect(page.getByText('Texte extractible —', { exact: false })).toBeVisible();
    await expect(page.getByText('Texte présent sur chaque page')).toBeVisible();
    await expect(page.getByRole('article', { name: 'Pages sans texte extractible' })).toHaveCount(
      0,
    );
  });

  test('une page sans texte isolée est une information, pas une anomalie', async ({ page }) => {
    await analyze(page, pdfFile('mixte.pdf', await buildMixedPdf()));
    await expect(page.getByText('3 pages sans texte extractible', { exact: false })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Pages sans texte extractible' })).toHaveCount(
      0,
    );
  });
});

test.describe('cohérence des rapports', () => {
  test('les compteurs, la grille et l’export reflètent exactement le résultat du moteur', async ({
    page,
  }) => {
    await analyze(page, pdfFile('coherence.pdf', await buildRichPdf()));
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Exporter en JSON' }).click(),
    ]);
    const report = JSON.parse(
      Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8'),
    );
    const { checks, executed, score, penaltyTotal, capped } = report.summary;

    const summary = page.getByRole('region', { name: 'Synthèse du diagnostic' });
    const counter = (label: string) =>
      summary.locator('dl > div').filter({ hasText: label }).locator('dd span').first();
    await expect(counter('Contrôles réussis')).toHaveText(String(checks.passed));
    await expect(counter('Avertissements')).toHaveText(String(checks.warning));
    await expect(counter('Problèmes détectés')).toHaveText(String(checks.problem));
    await expect(counter('Non vérifiés')).toHaveText(String(checks.unverified));

    const statusTotal = Object.values(checks as Record<string, number>).reduce(
      (sum, value) => sum + value,
      0,
    );
    expect(statusTotal).toBe(report.checks.length);
    expect(executed).toBe(report.checks.length - checks['not-applicable']);
    if (!capped) expect(score).toBe(Math.max(0, Math.round(100 - penaltyTotal)));
    await expect(page.getByText(`score de diagnostic ${score}/100`, { exact: false })).toHaveCount(
      1,
    );

    // Chaque problème, avertissement ou contrôle non vérifié propose une recommandation.
    for (const group of ['Problèmes détectés', 'Avertissements']) {
      const section = page.getByRole('region', { name: new RegExp(`^${group}`) });
      const cards = section.getByRole('article');
      const count = await cards.count();
      expect(count).toBe(group === 'Avertissements' ? checks.warning : checks.problem);
      for (let index = 0; index < count; index++)
        await expect(cards.nth(index)).toContainText('Recommandation');
    }
  });

  test('exporte en PDF le rapport partiel d’un document illisible', async ({ page }) => {
    const { headerOnly } = await buildCorruptedPdfs();
    await analyze(page, pdfFile('export-illisible.pdf', headerOnly));
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Télécharger mon rapport' }).click(),
    ]);
    const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
    const { pages } = await inspectPdf(new Uint8Array(bytes));
    const text = pages.join('\n').replace(/\s+/g, ' ');
    for (const expected of [
      'export-illisible.pdf',
      'Non calculé',
      'Illisible',
      'Limites du diagnostic',
    ]) {
      expect(text).toContain(expected);
    }
  });
});
