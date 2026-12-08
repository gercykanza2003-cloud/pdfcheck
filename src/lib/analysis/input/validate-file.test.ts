import { describe, expect, it } from 'vitest';
import { MAX_FILE_SIZE } from '../constants';
import { AnalysisError } from '../errors';
import { checkFileSize, fileExtension, validatePdfFile } from './validate-file';

const file = (content: BlobPart, name: string, type = 'application/pdf') =>
  new File([content], name, { type });

async function errorOf(promise: Promise<unknown>): Promise<AnalysisError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AnalysisError) return error;
  }
  throw new Error('Une AnalysisError était attendue');
}

describe('validation des fichiers', () => {
  it('limite la taille à 20 Mo', () => {
    expect(MAX_FILE_SIZE).toBe(20 * 1024 * 1024);
    expect(() => checkFileSize(MAX_FILE_SIZE)).not.toThrow();
    expect(() => checkFileSize(MAX_FILE_SIZE + 1)).toThrow(
      expect.objectContaining({ code: 'too-large' }),
    );
    expect(() => checkFileSize(0)).toThrow(expect.objectContaining({ code: 'empty-file' }));
  });

  it('se fie au contenu et non à l’extension', async () => {
    await expect(validatePdfFile(file('%PDF-1.7\n', 'rapport.pdf'))).resolves.toEqual({
      signatureOffset: 0,
      extension: 'pdf',
    });
    await expect(validatePdfFile(file('%PDF-1.4\n', 'export.TXT', 'text/plain'))).resolves.toEqual({
      signatureOffset: 0,
      extension: 'txt',
    });
  });

  it('refuse un faux PDF en précisant son type réel', async () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const error = await errorOf(validatePdfFile(file(png, 'photo.pdf')));
    expect(error.code).toBe('not-pdf');
    expect(error.detail).toBe('une image PNG');
  });

  it('refuse un fichier trop volumineux sans le lire', async () => {
    const huge = { name: 'gros.pdf', size: MAX_FILE_SIZE + 1, slice: () => new Blob(['%PDF-1.7']) };
    expect((await errorOf(validatePdfFile(huge))).code).toBe('too-large');
  });

  it('extrait l’extension en minuscules', () => {
    expect(fileExtension('Rapport.Final.PDF')).toBe('pdf');
    expect(fileExtension('sans-extension')).toBeNull();
  });
});
