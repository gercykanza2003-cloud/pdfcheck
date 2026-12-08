/**
 * Génère src/app/apple-icon.png (180 × 180) à partir de l'icône du site, avec Chromium (Playwright).
 * Icône pleine (sans coins arrondis ni transparence) : iOS applique lui-même son masque, et le logo
 * déclaré dans les données structurées (Organization.logo) doit être une image matricielle d'au moins
 * 112 × 112 px. À relancer seulement si src/app/icon.svg change : node scripts/render-apple-icon.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = path.resolve(import.meta.dirname, '..');
const SIZE = 180;

const source = await readFile(path.join(root, 'src/app/icon.svg'), 'utf8');
// Cadrage sur le carré coloré (2 → 30), sans arrondi : le pictogramme occupe davantage la surface.
const fullBleed = source
  .replace('viewBox="0 0 32 32"', 'viewBox="2 2 28 28"')
  .replace(
    /<rect x="2" y="2" width="28" height="28" rx="8"/,
    '<rect x="2" y="2" width="28" height="28"',
  );
if (fullBleed === source)
  throw new Error('icon.svg a changé : adapter le cadrage de render-apple-icon.mjs');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: SIZE, height: SIZE },
    deviceScaleFactor: 1,
  });
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(fullBleed).toString('base64')}`;
  await page.setContent(
    `<body style="margin:0"><img src="${dataUrl}" width="${SIZE}" height="${SIZE}" style="display:block"></body>`,
  );
  await page.locator('img').evaluate((img) => img.decode());
  const png = await page.screenshot({
    type: 'png',
    clip: { x: 0, y: 0, width: SIZE, height: SIZE },
  });
  await writeFile(path.join(root, 'src/app/apple-icon.png'), png);
  console.info(`src/app/apple-icon.png : ${png.length} octets`);
} finally {
  await browser.close();
}
