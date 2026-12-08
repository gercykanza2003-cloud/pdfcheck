import type { Page } from '@playwright/test';
import { openPage, pdfFile, selectPdf, startAnalysis, test, expect } from './helpers';
import { ANALYZER_PAGE, GUIDES, guidePath } from '../src/content/guides';
import { buildRichPdf } from '../src/test/pdf-fixtures';

const GUIDE_PAGES = GUIDES.map((guide) => guidePath(guide.slug));

const CONTENT_PAGES = [
  '/',
  '/analyser-un-pdf-en-ligne',
  '/guides',
  ...GUIDE_PAGES,
  '/mentions-legales',
  '/confidentialite',
  '/conditions',
];

/** Niveaux de titre sautés dans le contenu principal (ex. un h4 directement sous un h2). */
async function headingSkips(page: Page): Promise<string[]> {
  return page.locator('main').evaluate((main) => {
    const skips: string[] = [];
    let previous = 0;
    for (const heading of main.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
      const level = Number(heading.tagName.slice(1));
      if (previous && level > previous + 1) {
        skips.push(`h${previous} → h${level} « ${heading.textContent?.trim().slice(0, 50)} »`);
      }
      previous = level;
    }
    return skips;
  });
}

/** Types schema.org déclarés par les blocs JSON-LD de la page. */
async function structuredDataTypes(page: Page): Promise<string[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.flatMap((block) => {
    const data: unknown = JSON.parse(block);
    return (Array.isArray(data) ? data : [data]).map((item) =>
      String((item as { '@type'?: unknown })['@type']),
    );
  });
}

test.describe('référencement', () => {
  test('chaque page a un titre, une description, une URL canonique et un seul h1', async ({
    page,
  }) => {
    const titles = new Set<string>();
    for (const path of CONTENT_PAGES) {
      await openPage(page, path);
      const title = await page.title();
      expect(title, path).not.toBe('');
      // Au-delà d'environ 60 caractères, Google tronque généralement le titre affiché.
      expect(title.length, `longueur du titre : ${path}`).toBeLessThanOrEqual(60);
      expect(titles.has(title), `titre unique : ${path}`).toBe(false);
      titles.add(title);
      expect(await headingSkips(page), `hiérarchie des titres : ${path}`).toEqual([]);
      for (const image of await page.locator('main img').all()) {
        expect(await image.getAttribute('alt'), `texte alternatif : ${path}`).toBeTruthy();
        expect(await image.getAttribute('width'), `largeur déclarée : ${path}`).toBeTruthy();
        expect(await image.getAttribute('height'), `hauteur déclarée : ${path}`).toBeTruthy();
      }
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description?.length ?? 0, `description de ${path}`).toBeGreaterThan(50);
      expect(description?.length ?? 0, `description de ${path}`).toBeLessThanOrEqual(160);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new RegExp(`${path === '/' ? '' : path}$`),
      );
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
      for (const script of await page
        .locator('script[type="application/ld+json"]')
        .allTextContents()) {
        expect(() => JSON.parse(script), `JSON-LD valide : ${path}`).not.toThrow();
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `défilement horizontal : ${path}`).toBeLessThanOrEqual(0);
    }
  });

  test('tous les liens internes mènent à une page existante', async ({ page, request }) => {
    const targets = new Set<string>();
    for (const path of CONTENT_PAGES) {
      await openPage(page, path);
      const hrefs = await page
        .locator('a[href^="/"]')
        .evaluateAll((links) =>
          links.map((link) => (link as HTMLAnchorElement).getAttribute('href') ?? ''),
        );
      for (const href of hrefs) targets.add(href.split('#')[0] || '/');
    }
    // Chaque page de contenu est atteignable depuis au moins un lien interne.
    for (const path of CONTENT_PAGES) expect(targets.has(path), `lien vers ${path}`).toBe(true);
    for (const target of targets) {
      const response = await request.get(target);
      expect(response.status(), target).toBe(200);
    }
  });

  test('chaque guide renvoie vers l’outil d’analyse et vers ses guides liés', async ({ page }) => {
    for (const guide of GUIDES) {
      const path = guidePath(guide.slug);
      await openPage(page, path);
      const main = page.locator('main');
      await expect(main.locator(`a[href="${ANALYZER_PAGE.path}"]`).first(), path).toBeAttached();
      for (const slug of guide.related) {
        await expect(
          main.locator(`a[href="${guidePath(slug)}"]`).first(),
          `${path} → ${slug}`,
        ).toBeAttached();
      }
    }
  });

  test('déclare des données structurées adaptées à chaque type de page', async ({ page }) => {
    const expected: Record<string, string[]> = {
      '/': ['Organization', 'WebSite', 'WebApplication', 'FAQPage'],
      [ANALYZER_PAGE.path]: ['WebPage', 'BreadcrumbList'],
      '/guides': ['CollectionPage', 'BreadcrumbList'],
      ...Object.fromEntries(
        GUIDES.map((guide) => [guidePath(guide.slug), ['TechArticle', 'BreadcrumbList']]),
      ),
    };
    for (const [path, types] of Object.entries(expected)) {
      await openPage(page, path);
      expect((await structuredDataTypes(page)).sort(), path).toEqual([...types].sort());
    }
  });

  test('le rapport renvoie vers le guide d’un constat, sans perdre le rapport', async ({
    page,
  }) => {
    await openPage(page, '/');
    await selectPdf(page, pdfFile('maillage.pdf', await buildRichPdf()));
    await startAnalysis(page);
    await page.waitForURL('**/rapport');
    const guideLink = page.getByRole('link', { name: /^Guide : / }).first();
    await expect(guideLink).toBeVisible();
    const href = await guideLink.getAttribute('href');
    expect(GUIDES.map((guide) => guidePath(guide.slug))).toContain(href);
    await guideLink.click();
    await page.waitForURL(`**${href}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goBack();
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('maillage.pdf');
  });

  test('publie robots.txt, le plan du site et l’image de partage', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const rules = await robots.text();
    expect(rules).toContain('Sitemap:');
    // /rapport reste explorable : c'est sa balise noindex qui l'exclut de l'index.
    expect(rules).not.toMatch(/Disallow:\s*\/\S/);

    const sitemap = await (await request.get('/sitemap.xml')).text();
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1] ?? '').pathname,
    );
    expect(paths.sort()).toEqual([...CONTENT_PAGES].sort());
    const dates = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
    expect(dates).toHaveLength(CONTENT_PAGES.length);
    for (const date of dates) expect(Number.isNaN(Date.parse(date ?? '')), date).toBe(false);
    const images = [...sitemap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(
      (match) => new URL(match[1] ?? '').pathname,
    );
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) {
      const response = await request.get(image);
      expect(response.status(), image).toBe(200);
      expect(response.headers()['content-type'], image).toMatch(/^image\//);
    }

    const image = await request.get('/opengraph-image');
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');

    // Icône Apple, aussi déclarée comme logo de l'organisation dans les données structurées.
    const logo = await request.get('/apple-icon.png');
    expect(logo.status()).toBe(200);
    expect(logo.headers()['content-type']).toBe('image/png');
  });

  test('analyse un document depuis la page dédiée', async ({ page }) => {
    await openPage(page, '/analyser-un-pdf-en-ligne');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'depuis-la-page.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await buildRichPdf()),
    });
    await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('depuis-la-page.pdf');
  });

  test('renvoie une page 404 explicite', async ({ page, consoleGuard }) => {
    consoleGuard.allow(/status of 404/);
    const response = await page.goto('/page-inexistante');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
  });
});
