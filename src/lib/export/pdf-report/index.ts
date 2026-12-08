import fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import type { Report } from '@/lib/analysis/types';
import { sanitizeReportForExport } from '../report-export';
import { composeReport } from './content';
import { COLORS } from './theme';
import { PdfWriter, yieldToMain } from './writer';

/** Police Inter (SIL OFL 1.1) réduite aux caractères latins, générée dans public/fonts par scripts/copy-assets.mjs. */
export interface ReportFontData {
  regular: Uint8Array;
  semibold: Uint8Array;
  bold: Uint8Array;
}

const FONT_FILES = {
  regular: 'inter-400.ttf',
  semibold: 'inter-600.ttf',
  bold: 'inter-700.ttf',
} as const;

/** Charge la police depuis le site lui-même (même origine : compatible avec la CSP `connect-src 'self'`). */
async function loadReportFonts(baseUrl = '/fonts'): Promise<ReportFontData> {
  const load = async (file: string) => {
    // eslint-disable-next-line no-restricted-globals -- police servie par le site lui-même (même origine)
    const response = await fetch(`${baseUrl}/${file}`);
    if (!response.ok) throw new Error(`Police indisponible (HTTP ${response.status}).`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const [regular, semibold, bold] = await Promise.all([
    load(FONT_FILES.regular),
    load(FONT_FILES.semibold),
    load(FONT_FILES.bold),
  ]);
  return { regular, semibold, bold };
}

/**
 * Génère le rapport PDF (A4, balisé, police incorporée) entièrement en mémoire. Le rapport est d'abord
 * expurgé : aucun extrait du contenu du document analysé n'y figure.
 */
export async function generatePdfReport(
  report: Report,
  fonts: ReportFontData,
  generatedAt: Date = new Date(),
): Promise<Uint8Array<ArrayBuffer>> {
  const safe = sanitizeReportForExport(report);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  // Polices déjà réduites au build (scripts/copy-assets.mjs) : incorporées telles quelles, car le
  // sous-ensemble calculé par fontkit produit des glyphes manquants dans plusieurs lecteurs.
  // Une police à la fois, en rendant la main entre chacune : l'interface reste réactive.
  const regular = await doc.embedFont(fonts.regular, { subset: false });
  await yieldToMain();
  const semibold = await doc.embedFont(fonts.semibold, { subset: false });
  await yieldToMain();
  const bold = await doc.embedFont(fonts.bold, { subset: false });
  await yieldToMain();

  doc.setTitle(`Rapport de diagnostic PDFCheck – ${safe.file.name}`, {
    showInWindowTitleBar: true,
  });
  doc.setSubject(`Diagnostic technique du fichier ${safe.file.name}`);
  doc.setAuthor('PDFCheck');
  doc.setKeywords(['PDFCheck', 'diagnostic PDF', 'rapport']);
  doc.setCreator('PDFCheck');
  doc.setProducer('PDFCheck (pdf-lib)');
  doc.setLanguage('fr-FR');
  doc.setCreationDate(generatedAt);
  doc.setModificationDate(generatedAt);

  const writer = new PdfWriter(doc, { regular, semibold, bold });
  await composeReport(writer, safe, generatedAt);
  writer.finish(
    (page, total) => ({
      left: `PDFCheck · Rapport de diagnostic · ${safe.file.name}`,
      right: `Page ${page} sur ${total}`,
    }),
    COLORS.ink500,
  );
  await yieldToMain();
  // Sans flux d'objets : un fichier plus simple, lisible par tous les lecteurs PDF. `objectsPerTick` :
  // pdf-lib rend la main au navigateur entre deux lots d'objets écrits.
  const bytes = await doc.save({ useObjectStreams: false, objectsPerTick: 20 });
  return new Uint8Array(bytes);
}

let fontsPromise: Promise<ReportFontData> | null = null;

/** Point d'entrée de l'interface : charge la police une seule fois, puis génère le rapport. */
export async function createPdfReport(report: Report): Promise<Uint8Array<ArrayBuffer>> {
  fontsPromise ??= loadReportFonts().catch((error: unknown) => {
    fontsPromise = null;
    throw error;
  });
  return generatePdfReport(report, await fontsPromise);
}
