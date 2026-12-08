/**
 * Performance et mémoire (Chromium : mesures via le protocole DevTools). Les seuils sont larges pour
 * tolérer une machine d'intégration continue plus lente ; ils détectent les régressions franches :
 * interface figée, moteur chargé trop tôt, fichier ou worker retenu en mémoire.
 */
import type { CDPSession, Page } from '@playwright/test';
import { MAX_FILE_SIZE } from '../src/lib/analysis/constants';
import { buildRichPdf, buildSizedPdf } from '../src/test/pdf-fixtures';
import {
  pdfFile,
  openPage,
  selectPdf,
  test,
  startAnalysis,
  expect,
  expectNoWorkers,
} from './helpers';

test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'Mesures fondées sur le protocole DevTools',
);

/** Plus longue tâche tolérée sur le fil principal pendant une action (ms). */
const LONG_TASK_BUDGET = 300;

async function heapUsage(cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  return (await cdp.send('Runtime.getHeapUsage')) as {
    usedSize: number;
    backingStorageSize?: number;
  };
}

async function watchLongTasks(page: Page) {
  await page.evaluate(() => {
    const store = window as unknown as { __longTasks: number[] };
    store.__longTasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.__longTasks.push(entry.duration);
    }).observe({ type: 'longtask' });
  });
  return async () => {
    const tasks = await page.evaluate(
      () => (window as unknown as { __longTasks: number[] }).__longTasks,
    );
    return Math.max(0, ...tasks);
  };
}

async function analyzeSelected(page: Page) {
  await startAnalysis(page);
  await page.waitForURL('**/rapport', { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Synthèse du diagnostic' })).toBeVisible();
}

test.describe('performance et mémoire', () => {
  test.describe.configure({ timeout: 180_000 });

  test('la page d’accueil ne charge ni PDF.js ni le générateur de rapport', async ({ page }) => {
    const scripts: number[] = [];
    const pdfjs: string[] = [];
    page.on('response', async (response) => {
      if (response.url().includes('/pdfjs/')) pdfjs.push(response.url());
      if (response.request().resourceType() === 'script')
        scripts.push((await response.body()).length);
    });
    await openPage(page, '/');
    await page.waitForLoadState('networkidle');
    const vitals = await page.evaluate(
      () =>
        new Promise<{ lcp: number; cls: number }>((resolve) => {
          const result = { lcp: 0, cls: 0 };
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) result.lcp = entry.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as Array<
              PerformanceEntry & { value: number; hadRecentInput: boolean }
            >) {
              if (!entry.hadRecentInput) result.cls += entry.value;
            }
          }).observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => resolve(result), 300);
        }),
    );
    const total = scripts.reduce((sum, size) => sum + size, 0);
    test.info().annotations.push({
      type: 'accueil',
      description: JSON.stringify({ ...vitals, javascript: total }),
    });
    expect(pdfjs, 'PDF.js chargé à la demande seulement').toEqual([]);
    // ~536 Ko non compressés aujourd'hui ; PDF.js (600 Ko) ou pdf-lib (1,1 Mo) feraient franchir le seuil.
    expect(total).toBeLessThan(800_000);
    expect(vitals.cls).toBeLessThan(0.1);
    expect(vitals.lcp).toBeLessThan(2_500);
  });

  test('l’analyse d’un PDF de 20 Mo garde l’interface réactive et ne retient ni fichier ni worker', async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await openPage(page, '/');
    await page.waitForLoadState('networkidle');
    const before = await heapUsage(cdp);
    await selectPdf(page, pdfFile('perf-20-mo.pdf', await buildSizedPdf(MAX_FILE_SIZE)));
    await expect(page.getByText('Prêt pour l’analyse')).toBeVisible();
    const longestTask = await watchLongTasks(page);

    const started = Date.now();
    await analyzeSelected(page);
    const duration = Date.now() - started;
    const longest = await longestTask();
    await expectNoWorkers(page);

    await page.getByRole('button', { name: 'Analyser un autre document' }).click();
    await page.waitForURL((url) => url.pathname === '/');
    const after = await heapUsage(cdp);
    const heapDelta = after.usedSize - before.usedSize;
    const storageDelta = (after.backingStorageSize ?? 0) - (before.backingStorageSize ?? 0);
    test.info().annotations.push({
      type: 'analyse 20 Mo',
      description: JSON.stringify({ duration, longest, heapDelta, storageDelta }),
    });
    expect(duration).toBeLessThan(30_000);
    expect(longest).toBeLessThan(LONG_TASK_BUDGET);
    // Le fichier (20 Mo) n'est plus en mémoire une fois l'analyse terminée.
    expect(storageDelta).toBeLessThan(5 * 1024 * 1024);
    expect(heapDelta).toBeLessThan(15 * 1024 * 1024);
  });

  test('la génération du rapport PDF ne fige pas l’interface', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, pdfFile('perf-rapport.pdf', await buildRichPdf()));
    await analyzeSelected(page);
    for (let run = 0; run < 2; run++) {
      const longestTask = await watchLongTasks(page);
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Télécharger mon rapport' }).click(),
      ]);
      await download.path();
      const longest = await longestTask();
      test.info().annotations.push({
        type: `rapport PDF ${run + 1}`,
        description: `${Math.round(longest)} ms`,
      });
      expect(longest).toBeLessThan(LONG_TASK_BUDGET);
    }
  });

  test('des analyses successives n’accumulent ni mémoire ni worker', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    const rich = await buildRichPdf();
    await openPage(page, '/');
    const sizes: number[] = [];
    for (let run = 0; run < 10; run++) {
      await selectPdf(page, pdfFile(`serie-${run}.pdf`, rich));
      await analyzeSelected(page);
      await page.getByRole('button', { name: 'Analyser un autre document' }).click();
      await page.waitForURL((url) => url.pathname === '/');
      if (run === 1 || run === 9) sizes.push((await heapUsage(cdp)).usedSize);
    }
    await expectNoWorkers(page);
    const growth = (sizes[1] ?? 0) - (sizes[0] ?? 0);
    test.info().annotations.push({
      type: 'croissance du tas sur 8 analyses',
      description: `${growth} octets`,
    });
    expect(growth).toBeLessThan(8 * 1024 * 1024);
  });
});
