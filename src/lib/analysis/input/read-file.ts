import { AnalysisError } from '../errors';

/** Lit le fichier localement, par blocs, en signalant la progression (0 → 1). */
export async function readFileBytes(
  file: File,
  options: { signal?: AbortSignal; onProgress?: (ratio: number) => void } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const { signal, onProgress } = options;
  try {
    if (typeof file.stream !== 'function') {
      const buffer = new Uint8Array(await file.arrayBuffer());
      onProgress?.(1);
      return buffer;
    }
    const output = new Uint8Array(file.size);
    const reader = file.stream().getReader();
    let offset = 0;
    for (;;) {
      if (signal?.aborted) {
        await reader.cancel();
        throw new AnalysisError('aborted');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > output.length) {
        throw new AnalysisError('read-failed');
      }
      output.set(value, offset);
      offset += value.length;
      onProgress?.(file.size ? offset / file.size : 1);
    }
    return offset === output.length ? output : output.slice(0, offset);
  } catch (error) {
    if (error instanceof AnalysisError) throw error;
    throw new AnalysisError('read-failed', { cause: error });
  }
}

/** Empreinte SHA-256 hexadécimale ; null hors contexte sécurisé (crypto.subtle indisponible). */
export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
