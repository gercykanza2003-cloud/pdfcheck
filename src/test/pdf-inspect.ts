/**
 * Lecture directe d'un PDF avec PDF.js, pour vérifier dans les tests ce qu'un lecteur en extrait
 * (texte de chaque page, arbre de structure, signets). Utilisé par Vitest et par Playwright :
 * pas d'alias d'import ici, et pdf.js est chargé dynamiquement (module ESM).
 */
import { createRequire } from 'node:module';
import path from 'node:path';

export interface PdfInspection {
  pages: string[];
  outline: string[];
  structureRoles: string[];
}

interface StructNode {
  role?: string;
  children?: StructNode[];
}

function collectRoles(node: StructNode | null | undefined, roles: string[]): void {
  if (!node) return;
  if (node.role) roles.push(node.role);
  for (const child of node.children ?? []) collectRoles(child, roles);
}

const pdfjsRoot = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));

export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspection> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({
    data: bytes.slice(),
    cMapUrl: `${path.join(pdfjsRoot, 'cmaps')}/`,
    cMapPacked: true,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    const structureRoles: string[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
          .join(''),
      );
      collectRoles((await page.getStructTree()) as StructNode | null, structureRoles);
      page.cleanup();
    }
    const outline = ((await doc.getOutline()) ?? []).map((item) => item.title);
    return { pages, outline, structureRoles };
  } finally {
    await task.destroy();
  }
}
