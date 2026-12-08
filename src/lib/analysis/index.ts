/**
 * API publique du moteur d'analyse.
 *
 * - `analyzePdf(file)` : point d'entrée navigateur (lecture locale du fichier, rien n'est envoyé).
 * - `analyzeBytes(bytes)` : cœur du moteur, indépendant du DOM (utilisé aussi par les tests en Node).
 *
 * L'interface l'importe dynamiquement (`loadEngine()`) pour ne charger PDF.js qu'au moment de l'analyse.
 */
import { collectFacts, inaccessibleFacts } from './collect/collect-facts';
import { scanBytesAsync } from './collect/raw/scan-bytes';
import { PAGE_LIMITS, TIMEOUTS } from './constants';
import { AnalysisError, isAnalysisError, throwIfAborted } from './errors';
import { readFileBytes, sha256Hex } from './input/read-file';
import { DETECTION_WINDOW } from './input/detect-type';
import { checkFileSize, validatePdfFile, validatePdfHead } from './input/validate-file';
import { BROWSER_ASSETS, openDocument, type PdfjsAssets } from './pdfjs/load-document';
import { buildReport } from './report/build-report';
import type {
  AnalysisProgress,
  AnalysisStage,
  FileFacts,
  PasswordReason,
  PdfFacts,
  Report,
} from './types';

export interface AnalyzeOptions {
  signal?: AbortSignal;
  onProgress?: (progress: AnalysisProgress) => void;
  /** Demande un mot de passe ; `null` : continuer sans (rapport limité à ce qui est vérifiable). */
  requestPassword?: (reason: PasswordReason) => Promise<string | null>;
  /** Assets PDF.js (par défaut, ceux servis par le site). */
  assets?: PdfjsAssets;
  pageLimits?: { text: number; content: number };
  timeouts?: { open?: number; page?: number };
}

export interface AnalyzeBytesOptions extends AnalyzeOptions {
  fileName: string;
  /** Le tampon peut être transféré à PDF.js (il devient alors inutilisable pour l'appelant). */
  transferOwnership?: boolean;
}

/** Bornes de progression de chaque étape, sur l'échelle globale 0 → 1. */
const STAGE_RANGE: Record<AnalysisStage, [number, number]> = {
  reading: [0, 0.1],
  scanning: [0.1, 0.18],
  opening: [0.18, 0.24],
  pages: [0.24, 0.96],
  report: [0.96, 1],
};

function progressReporter(onProgress: AnalyzeOptions['onProgress']) {
  return (stage: AnalysisStage, local: number, extra?: Partial<AnalysisProgress>) => {
    const [start, end] = STAGE_RANGE[stage];
    onProgress?.({
      stage,
      ratio: start + (end - start) * Math.min(1, Math.max(0, local)),
      ...extra,
    });
  };
}

/** Convertit toute erreur inattendue en erreur du domaine. */
function asAnalysisError(error: unknown, signal: AbortSignal | undefined): AnalysisError {
  if (signal?.aborted) return new AnalysisError('aborted', { cause: error });
  if (isAnalysisError(error)) return error;
  return new AnalysisError('unknown', { cause: error });
}

/**
 * Analyse un PDF fourni sous forme d'octets. Lève une `AnalysisError` seulement si l'analyse est
 * impossible (pas un PDF, trop volumineux, annulation) ; un PDF protégé ou endommagé produit un
 * rapport qui distingue ce qui a été vérifié de ce qui ne l'a pas été.
 */
export async function analyzeBytes(
  bytes: Uint8Array,
  options: AnalyzeBytesOptions,
): Promise<Report> {
  const { signal, requestPassword, fileName } = options;
  const report = progressReporter(options.onProgress);
  const startedAt = performance.now();
  try {
    checkFileSize(bytes.byteLength);
    const validated = validatePdfHead(bytes.subarray(0, DETECTION_WINDOW), fileName);
    throwIfAborted(signal);

    report('scanning', 0);
    // PDF.js transfère le tampon à son worker (il devient inutilisable) : on travaille sur une copie,
    // sauf si l'appelant cède explicitement son tampon (lecture d'un fichier par `analyzePdf`).
    const data: Uint8Array<ArrayBuffer> =
      options.transferOwnership && bytes.buffer instanceof ArrayBuffer
        ? (bytes as Uint8Array<ArrayBuffer>)
        : new Uint8Array(bytes);
    const [sha256, raw] = await Promise.all([
      sha256Hex(data),
      scanBytesAsync(data, { signal, onProgress: (ratio) => report('scanning', ratio) }),
    ]);
    throwIfAborted(signal);
    const file: FileFacts = {
      name: fileName,
      size: bytes.byteLength,
      sha256,
      extension: validated.extension,
      signatureOffset: validated.signatureOffset,
    };

    report('opening', 0);
    const opened = await openDocument(data, {
      assets: options.assets ?? BROWSER_ASSETS,
      signal,
      requestPassword,
      openTimeoutMs: options.timeouts?.open ?? TIMEOUTS.open,
    });

    let facts: PdfFacts;
    if (opened.status !== 'opened') {
      facts = inaccessibleFacts({
        file,
        raw,
        access: opened.status,
        openError: opened.status === 'unreadable' ? opened.error : null,
        startedAt,
      });
    } else {
      try {
        report('pages', 0);
        facts = await collectFacts(opened.doc, {
          file,
          raw,
          passwordUsed: opened.passwordUsed,
          startedAt,
          signal,
          pageLimits: options.pageLimits ?? { ...PAGE_LIMITS },
          pageTimeoutMs: options.timeouts?.page ?? TIMEOUTS.page,
          onPageProgress: (done, total) =>
            report('pages', done / total, { page: done, pageCount: total }),
        });
      } finally {
        // Libère le document et le worker PDF.js, y compris en cas d'erreur ou d'annulation.
        await opened.close();
      }
    }

    report('report', 0);
    const result = buildReport(facts);
    report('report', 1);
    return result;
  } catch (error) {
    throw asAnalysisError(error, signal);
  }
}

/** Point d'entrée navigateur : valide le fichier, le lit localement puis l'analyse. */
export async function analyzePdf(file: File, options: AnalyzeOptions = {}): Promise<Report> {
  const report = progressReporter(options.onProgress);
  try {
    await validatePdfFile(file);
    report('reading', 0);
    const bytes = await readFileBytes(file, {
      signal: options.signal,
      onProgress: (ratio) => report('reading', ratio),
    });
    return await analyzeBytes(bytes, { ...options, fileName: file.name, transferOwnership: true });
  } catch (error) {
    throw asAnalysisError(error, options.signal);
  }
}

export { AnalysisError, isAnalysisError } from './errors';
export type { AnalysisErrorCode } from './errors';
export { openDocumentCount } from './pdfjs/resources';
export type * from './types';
