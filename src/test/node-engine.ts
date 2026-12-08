/**
 * Exécution du moteur et de PDF.js sous Node pour les tests : mêmes options que dans le navigateur,
 * assets lus directement depuis pdfjs-dist.
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { analyzeBytes, type AnalyzeBytesOptions } from '@/lib/analysis';
import type { PdfjsAssets } from '@/lib/analysis/pdfjs/load-document';
import type { Report } from '@/lib/analysis/types';
import type { ReportFontData } from '@/lib/export/pdf-report';

const require = createRequire(import.meta.url);
const pdfjsRoot = path.dirname(require.resolve('pdfjs-dist/package.json'));

export const NODE_ASSETS: PdfjsAssets = {
  cMapUrl: `${path.join(pdfjsRoot, 'cmaps')}/`,
  iccUrl: `${path.join(pdfjsRoot, 'iccs')}/`,
  wasmUrl: `${path.join(pdfjsRoot, 'wasm')}/`,
};

export function analyzeInNode(
  bytes: Uint8Array,
  options: Partial<AnalyzeBytesOptions> = {},
): Promise<Report> {
  return analyzeBytes(bytes, { fileName: 'document.pdf', assets: NODE_ASSETS, ...options });
}

/** Police du rapport PDF, telle que servie par le site (générée par `pnpm assets`, lancé avant les tests). */
export async function readReportFonts(): Promise<ReportFontData> {
  const root = path.resolve(import.meta.dirname, '../../public/fonts');
  const load = async (file: string) => {
    try {
      return new Uint8Array(await readFile(path.join(root, file)));
    } catch {
      throw new Error(`Police ${file} introuvable dans public/fonts : exécutez « pnpm assets ».`);
    }
  };
  return {
    regular: await load('inter-400.ttf'),
    semibold: await load('inter-600.ttf'),
    bold: await load('inter-700.ttf'),
  };
}
