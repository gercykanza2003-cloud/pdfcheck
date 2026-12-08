import { MAX_FILE_SIZE } from '../constants';
import { AnalysisError } from '../errors';
import { DETECTION_WINDOW, detectFileType } from './detect-type';

export interface FileLike {
  name: string;
  size: number;
  slice(start?: number, end?: number): Blob;
}

export interface ValidatedFile {
  /** Position de la signature `%PDF-` dans le contenu. */
  signatureOffset: number;
  /** Extension du nom de fichier, en minuscules (null si absente). */
  extension: string | null;
}

export function fileExtension(name: string): string | null {
  const match = /\.([^./\\]+)$/.exec(name.trim());
  return match?.[1] ? match[1].toLowerCase() : null;
}

/** Vérifications immédiates, sans lecture du contenu. */
export function checkFileSize(size: number): void {
  if (size === 0) throw new AnalysisError('empty-file');
  if (size > MAX_FILE_SIZE) throw new AnalysisError('too-large');
}

/**
 * Valide un fichier avant analyse : taille (20 Mo au plus) et type réel, déterminé par le contenu.
 * Lève une `AnalysisError` explicite ; un fichier nommé « .pdf » mais d'un autre type est refusé,
 * un PDF portant une autre extension est accepté.
 */
export async function validatePdfFile(file: FileLike): Promise<ValidatedFile> {
  checkFileSize(file.size);
  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, DETECTION_WINDOW).arrayBuffer());
  } catch (error) {
    throw new AnalysisError('read-failed', { cause: error });
  }
  return validatePdfHead(head, file.name);
}

export function validatePdfHead(head: Uint8Array, name: string): ValidatedFile {
  const detected = detectFileType(head);
  if (detected.kind === 'empty') throw new AnalysisError('empty-file');
  if (detected.kind === 'other') throw new AnalysisError('not-pdf', { detail: detected.label });
  return { signatureOffset: detected.signatureOffset, extension: fileExtension(name) };
}
