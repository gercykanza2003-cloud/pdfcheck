// Assets servis par le site, générés depuis node_modules (jamais commités) :
// - pdf.js (worker « legacy », CMaps, profils ICC, WASM), servis depuis notre propre domaine : aucun CDN tiers,
//   et la version du worker correspond toujours exactement à celle de l'API (pdfjs-dist épinglé) ;
// - la police Inter du rapport PDF, réduite aux caractères latins.
// Les polices standard de pdf.js ne sont volontairement PAS copiées : sans elles, pdf.js signale
// correctement les polices non incorporées (voir CLAUDE.md, « Pièges pdf.js »).
//
// Utilisation : `node scripts/copy-assets.mjs` (pnpm assets) régénère tout. next.config.ts appelle
// ensureAssets() au démarrage de `next build` et `next dev` : le build reste complet même lancé directement
// par `next build` (préréglage d'un hébergeur, par exemple).
import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pdfjsTarget = path.join(projectRoot, 'public/pdfjs');
const fontsTarget = path.join(projectRoot, 'public/fonts');

/**
 * Nom du worker publié. Extension `.js` plutôt que `.mjs` : tous les hébergeurs statiques servent `.js`
 * avec un type JavaScript, condition pour qu'un worker de module se charge.
 */
export const WORKER_FILE = 'pdf.worker.min.js';
const FONT_FILES = [
  ['inter-400.ttf', '400Regular/Inter_400Regular.ttf'],
  ['inter-600.ttf', '600SemiBold/Inter_600SemiBold.ttf'],
  ['inter-700.ttf', '700Bold/Inter_700Bold.ttf'],
];

async function pdfjsVersion() {
  const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  return { root, version };
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function copyPdfjs() {
  const { root, version } = await pdfjsVersion();
  await rm(pdfjsTarget, { recursive: true, force: true });
  await mkdir(pdfjsTarget, { recursive: true });
  await cp(path.join(root, 'legacy/build/pdf.worker.min.mjs'), path.join(pdfjsTarget, WORKER_FILE));
  await cp(path.join(root, 'cmaps'), path.join(pdfjsTarget, 'cmaps'), { recursive: true });
  await cp(path.join(root, 'iccs'), path.join(pdfjsTarget, 'iccs'), { recursive: true });
  await cp(path.join(root, 'wasm'), path.join(pdfjsTarget, 'wasm'), {
    recursive: true,
    // quickjs (exécution du JavaScript des PDF) est exclu : PDFCheck n'exécute jamais ce code.
    filter: (src) => !/^(LICENSE|quickjs)/.test(path.basename(src)),
  });
  await cp(path.join(root, 'LICENSE'), path.join(pdfjsTarget, 'LICENSE'));
  await writeFile(path.join(pdfjsTarget, 'VERSION'), `${version}\n`);
  return version;
}

// Police Inter (SIL OFL 1.1), incorporée dans les rapports PDF générés localement. Elle est réduite ici
// aux caractères latins et à la ponctuation courante (HarfBuzz) : le sous-ensemble produit par fontkit
// à la volée affiche des glyphes manquants dans plusieurs lecteurs PDF. Les caractères absents sont
// remplacés par « ? » au moment de la génération (src/lib/export/pdf-report/writer.ts).
const range = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, index) => String.fromCodePoint(from + index)).join('');
const REPORT_CHARACTERS = [
  range(0x20, 0x7e), // ASCII
  range(0xa0, 0x17f), // Latin-1, Latin étendu A
  range(0x218, 0x21b), // ș ț (roumain)
  range(0x2000, 0x206f), // ponctuation (espaces fines, guillemets, tirets, points de suspension)
  range(0x20a0, 0x20cf), // symboles monétaires
  range(0x2100, 0x214f), // symboles de lettres (№, ™)
  range(0x2190, 0x21ff), // flèches
  range(0x2200, 0x22ff), // opérateurs mathématiques (−, ≤, ≥)
  range(0x25a0, 0x25ff), // formes géométriques
  '✓✕', // ✓ ✕
].join('');

async function buildReportFonts() {
  const { default: subsetFont } = await import('subset-font');
  const fontsRoot = path.dirname(require.resolve('@expo-google-fonts/inter/package.json'));
  await rm(fontsTarget, { recursive: true, force: true });
  await mkdir(fontsTarget, { recursive: true });
  for (const [file, source] of FONT_FILES) {
    const subset = await subsetFont(
      await readFile(path.join(fontsRoot, source)),
      REPORT_CHARACTERS,
      {
        targetFormat: 'truetype',
        noLayoutClosure: true,
      },
    );
    await writeFile(path.join(fontsTarget, file), subset);
  }
  await cp(path.join(fontsRoot, 'LICENSE_FONT'), path.join(fontsTarget, 'LICENSE-Inter.txt'));
}

/** Régénère tous les assets. */
export async function copyAssets() {
  const version = await copyPdfjs();
  console.log(`pdf.js ${version} : assets copiés dans public/pdfjs/`);
  await buildReportFonts();
  console.log('Inter : polices du rapport PDF générées dans public/fonts/');
}

/** Vrai si les assets sont présents et correspondent à la version installée de pdf.js. */
export async function assetsAreCurrent() {
  const { version } = await pdfjsVersion();
  let published = '';
  try {
    published = (await readFile(path.join(pdfjsTarget, 'VERSION'), 'utf8')).trim();
  } catch {
    return false;
  }
  if (published !== version) return false;
  const required = [
    path.join(pdfjsTarget, WORKER_FILE),
    path.join(pdfjsTarget, 'cmaps'),
    path.join(pdfjsTarget, 'wasm'),
    ...FONT_FILES.map(([file]) => path.join(fontsTarget, file)),
  ];
  for (const file of required) if (!(await exists(file))) return false;
  return true;
}

/** Génère les assets seulement s'ils manquent ou sont périmés. */
export async function ensureAssets() {
  if (await assetsAreCurrent()) return 'current';
  await copyAssets();
  return 'generated';
}

// Exécution directe (`node scripts/copy-assets.mjs`). Pas d'`await` au niveau du module : il reste
// importable de façon synchrone par next.config.ts.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  copyAssets().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
