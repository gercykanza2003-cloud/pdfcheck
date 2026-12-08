/**
 * Erreurs qui empêchent toute analyse. Un PDF corrompu ou protégé n'en fait PAS partie :
 * il produit un rapport qui explique ce qui a pu être vérifié (voir `DocumentAccess`).
 */
export type AnalysisErrorCode =
  'empty-file' | 'too-large' | 'not-pdf' | 'read-failed' | 'engine-failed' | 'aborted' | 'unknown';

export class AnalysisError extends Error {
  readonly code: AnalysisErrorCode;
  /** Précision lisible, par exemple le type réel détecté (« une image PNG »). */
  readonly detail: string | null;

  constructor(code: AnalysisErrorCode, options?: { cause?: unknown; detail?: string | null }) {
    super(`Analyse impossible : ${code}`, { cause: options?.cause });
    this.name = 'AnalysisError';
    this.code = code;
    this.detail = options?.detail ?? null;
  }
}

export function isAnalysisError(error: unknown): error is AnalysisError {
  return error instanceof AnalysisError;
}

export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new AnalysisError('aborted');
}
