/**
 * Hébergement statique : l'export doit fonctionner sans aucun serveur applicatif. Ces tests vérifient le
 * chargement du worker PDF.js, les ressources servies à la demande et les en-têtes de sécurité.
 */
import { openPage, test, expect } from './helpers';
import { buildRichPdf } from '../src/test/pdf-fixtures';

test.describe('hébergement statique', () => {
  test('charge PDF.js dans un worker servi par le site, avec un type JavaScript', async ({
    page,
  }) => {
    const workers: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    const workerResponse = page.waitForResponse((response) =>
      response.url().includes('/pdfjs/pdf.worker.min.js'),
    );

    await openPage(page, '/');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'worker.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await buildRichPdf()),
    });
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    const response = await workerResponse;
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('worker.pdf');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/javascript/);
    // Un vrai worker (pas le repli dans le fil principal) a été créé à partir du fichier du site.
    expect(workers.some((url) => new URL(url).pathname === '/pdfjs/pdf.worker.min.js')).toBe(true);
  });

  test('sert les ressources PDF.js et la police du rapport à la demande', async ({ request }) => {
    const resources: Array<[string, RegExp | null]> = [
      ['/pdfjs/VERSION', null],
      ['/pdfjs/cmaps/UniJIS-UCS2-H.bcmap', null],
      ['/pdfjs/iccs/CGATS001Compat-v2-micro.icc', null],
      ['/pdfjs/wasm/openjpeg.wasm', /application\/wasm/],
      ['/pdfjs/wasm/jbig2.wasm', /application\/wasm/],
      ['/pdfjs/wasm/qcms_bg.wasm', /application\/wasm/],
      ['/fonts/inter-400.ttf', null],
      ['/fonts/inter-600.ttf', null],
      ['/fonts/inter-700.ttf', null],
    ];
    for (const [path, type] of resources) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      if (type) expect(response.headers()['content-type'], path).toMatch(type);
    }
  });

  test('applique les en-têtes de sécurité aux pages, à la page 404 et aux ressources', async ({
    request,
  }) => {
    for (const path of [
      '/',
      '/rapport',
      '/guides/accessibilite-pdf',
      '/page-inexistante',
      '/pdfjs/VERSION',
    ]) {
      const response = await request.get(path);
      const headers = response.headers();
      expect(headers['content-security-policy'], path).toContain("connect-src 'self'");
      expect(headers['content-security-policy'], path).toContain("worker-src 'self'");
      expect(headers['x-content-type-options'], path).toBe('nosniff');
      expect(headers['x-frame-options'], path).toBe('DENY');
      expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
    }
  });

  test('sert chaque page exportée sans serveur applicatif', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1] ?? '').pathname,
    );
    for (const path of [
      ...paths,
      '/rapport',
      '/robots.txt',
      '/sitemap.xml',
      '/icon.svg',
      '/opengraph-image',
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
    }
    expect((await request.get('/guides/inexistant')).status()).toBe(404);
  });

  test('exclut de l’index les données de navigation de Next.js, pas les pages', async ({
    request,
  }) => {
    for (const path of ['/index.txt', '/guides.txt', '/guides/__next._tree.txt']) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(response.headers()['x-robots-tag'], path).toBe('noindex');
    }
    for (const path of ['/', '/guides', '/sitemap.xml']) {
      expect((await request.get(path)).headers()['x-robots-tag'], path).toBeUndefined();
    }
  });
});
