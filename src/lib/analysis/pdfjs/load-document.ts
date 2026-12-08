import {
  getDocument,
  GlobalWorkerOptions,
  PasswordResponses,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import { TIMEOUTS } from '../constants';
import { AnalysisError } from '../errors';
import type { OpenError, PasswordReason } from '../types';
import { trackOpenDocument } from './resources';
import { TimeoutError } from './timeout';

export interface PdfjsAssets {
  /** URL du worker PDF.js. Absent en Node (worker simulé). */
  workerSrc?: string;
  cMapUrl: string;
  iccUrl: string;
  wasmUrl: string;
}

/** Assets auto-hébergés, copiés dans public/pdfjs/ par scripts/copy-assets.mjs. */
export const BROWSER_ASSETS: PdfjsAssets = {
  workerSrc: '/pdfjs/pdf.worker.min.js',
  cMapUrl: '/pdfjs/cmaps/',
  iccUrl: '/pdfjs/iccs/',
  wasmUrl: '/pdfjs/wasm/',
};

export interface OpenDocumentOptions {
  assets: PdfjsAssets;
  signal?: AbortSignal;
  /**
   * Demande un mot de passe. `null` : poursuivre sans mot de passe (le contenu ne sera pas analysé).
   * Sans cette fonction, un document protégé est traité comme « mot de passe requis ».
   */
  requestPassword?: (reason: PasswordReason) => Promise<string | null>;
  openTimeoutMs?: number;
}

export type OpenResult =
  | { status: 'opened'; doc: PDFDocumentProxy; passwordUsed: boolean; close: () => Promise<void> }
  | { status: 'password-required' }
  | { status: 'unreadable'; error: OpenError };

/** Nettoie un message technique (longueur, caractères de contrôle) avant de l'afficher. */
function sanitize(message: string): string {
  return message
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, 240);
}

/** Les erreurs de mise en route du worker relèvent du moteur, pas du document analysé. */
function isEngineFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /worker|dynamically imported module|importScripts/i.test(error.message);
}

function describeOpenError(error: unknown): OpenError {
  if (error instanceof TimeoutError) {
    return { kind: 'timeout', message: 'Ouverture interrompue : délai dépassé.' };
  }
  const name = error instanceof Error ? error.name : '';
  const message = sanitize(error instanceof Error ? error.message : String(error));
  if (name === 'InvalidPDFException' || name === 'MissingPDFException' || name === 'FormatError') {
    return { kind: 'invalid-structure', message };
  }
  return { kind: 'unexpected', message: message || 'Erreur inattendue de PDF.js.' };
}

/**
 * Ouvre un PDF avec PDF.js. Garantit la destruction de la tâche de chargement (et de son worker)
 * sur tous les chemins : échec, annulation, mot de passe non fourni, puis `close()` après l'analyse.
 * Attention : `data` est transféré au worker et devient inutilisable ensuite.
 */
export async function openDocument(
  data: Uint8Array,
  { assets, signal, requestPassword, openTimeoutMs = TIMEOUTS.open }: OpenDocumentOptions,
): Promise<OpenResult> {
  if (signal?.aborted) throw new AnalysisError('aborted');
  if (assets.workerSrc) GlobalWorkerOptions.workerSrc = assets.workerSrc;

  const task: PDFDocumentLoadingTask = getDocument({
    data,
    cMapUrl: assets.cMapUrl,
    cMapPacked: true,
    iccUrl: assets.iccUrl,
    wasmUrl: assets.wasmUrl,
    // Pas de standardFontDataUrl et polices système autorisées : PDF.js signale alors
    // `missingFile` pour toute police non incorporée, y compris les 14 polices standard.
    useSystemFonts: true,
    disableFontFace: true,
    fontExtraProperties: true,
    enableXfa: false,
    stopAtErrors: false,
    verbosity: 0,
  });
  const release = trackOpenDocument();
  const destroy = async () => {
    try {
      await task.destroy();
    } finally {
      release();
    }
  };

  let passwordUsed = false;
  let passwordDeclined = false;

  // Délai d'ouverture : il protège d'un blocage de PDF.js mais est suspendu pendant la saisie du
  // mot de passe, qui dépend de l'utilisateur.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectOpening: (error: unknown) => void = () => undefined;
  const armTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(() => rejectOpening(new TimeoutError(openTimeoutMs)), openTimeoutMs);
  };
  const opening = new Promise<PDFDocumentProxy>((resolve, reject) => {
    rejectOpening = reject;
    task.promise.then(resolve, reject);
  });

  task.onPassword = (provide: (password: string) => void, reason: number) => {
    clearTimeout(timer);
    const why: PasswordReason =
      reason === PasswordResponses.INCORRECT_PASSWORD ? 'incorrect' : 'required';
    const declined = () => {
      passwordDeclined = true;
      void task.destroy();
    };
    if (!requestPassword) {
      declined();
      return;
    }
    requestPassword(why).then((password) => {
      if (signal?.aborted || password === null) {
        declined();
        return;
      }
      passwordUsed = true;
      armTimer();
      provide(password);
    }, declined);
  };

  const onAbort = () => void task.destroy();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    armTimer();
    const doc = await opening;
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    return { status: 'opened', doc, passwordUsed, close: destroy };
  } catch (error) {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    await destroy();
    if (signal?.aborted) throw new AnalysisError('aborted', { cause: error });
    if (passwordDeclined || (error instanceof Error && error.name === 'PasswordException')) {
      return { status: 'password-required' };
    }
    if (isEngineFailure(error)) throw new AnalysisError('engine-failed', { cause: error });
    return { status: 'unreadable', error: describeOpenError(error) };
  }
}
