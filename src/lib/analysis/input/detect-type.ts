import { PDF_SIGNATURE_WINDOW } from '../constants';

/**
 * Détection du type réel d'un fichier à partir de ses premiers octets (« nombres magiques »).
 * L'extension et le type MIME annoncés par le navigateur ne font jamais foi.
 */
export type DetectedType =
  { kind: 'pdf'; signatureOffset: number } | { kind: 'empty' } | { kind: 'other'; label: string };

/** Nombre d'octets à lire en tête de fichier pour la détection. */
export const DETECTION_WINDOW = PDF_SIGNATURE_WINDOW;

const latin1 = (bytes: Uint8Array, start = 0, end = bytes.length) =>
  String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)));

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function zipLabel(head: string): string {
  if (head.includes('mimetypeapplication/epub+zip')) return 'un livre numérique EPUB';
  if (head.includes('mimetypeapplication/vnd.oasis.opendocument.text'))
    return 'un document texte OpenDocument (.odt)';
  if (head.includes('mimetypeapplication/vnd.oasis.opendocument.spreadsheet')) {
    return 'un classeur OpenDocument (.ods)';
  }
  if (head.includes('mimetypeapplication/vnd.oasis.opendocument.presentation')) {
    return 'une présentation OpenDocument (.odp)';
  }
  if (head.includes('word/')) return 'un document Word (.docx)';
  if (head.includes('xl/')) return 'un classeur Excel (.xlsx)';
  if (head.includes('ppt/')) return 'une présentation PowerPoint (.pptx)';
  if (head.includes('[Content_Types].xml'))
    return 'un document Microsoft Office (Word, Excel ou PowerPoint)';
  return 'une archive ZIP';
}

function isMostlyText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let printable = 0;
  for (const byte of bytes) {
    if (byte === 0) return false;
    if (byte === 0x09 || byte === 0x0a || byte === 0x0d || byte >= 0x20) printable++;
  }
  return printable / bytes.length > 0.95;
}

export function detectFileType(head: Uint8Array): DetectedType {
  if (head.length === 0) return { kind: 'empty' };

  // La norme tolère des octets avant l'en-tête : les lecteurs le cherchent dans le premier kilo-octet.
  const window = latin1(head, 0, PDF_SIGNATURE_WINDOW);
  const signatureOffset = window.indexOf('%PDF-');
  if (signatureOffset !== -1) return { kind: 'pdf', signatureOffset };

  const other = (label: string): DetectedType => ({ kind: 'other', label });
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return other('une image PNG');
  if (startsWith(head, [0xff, 0xd8, 0xff])) return other('une image JPEG');
  if (window.startsWith('GIF87a') || window.startsWith('GIF89a')) return other('une image GIF');
  if (window.startsWith('RIFF') && latin1(head, 8, 12) === 'WEBP') return other('une image WebP');
  if (startsWith(head, [0x49, 0x49, 0x2a, 0x00]) || startsWith(head, [0x4d, 0x4d, 0x00, 0x2a])) {
    return other('une image TIFF');
  }
  if (latin1(head, 4, 8) === 'ftyp') {
    const brand = latin1(head, 8, 12);
    if (/^(heic|heix|mif1|msf1|avif)$/.test(brand)) return other('une image HEIC ou AVIF');
    return other('un fichier vidéo ou audio');
  }
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) return other(zipLabel(window));
  if (startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return other('un ancien document Microsoft Office (.doc, .xls ou .ppt)');
  }
  if (startsWith(head, [0x1f, 0x8b])) return other('une archive compressée (gzip)');
  if (window.startsWith('Rar!')) return other('une archive RAR');
  if (startsWith(head, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return other('une archive 7-Zip');
  if (window.startsWith('{\\rtf')) return other('un document RTF');
  if (window.startsWith('%!PS')) return other('un fichier PostScript');

  const text = window
    .replace(/^﻿|^\xEF\xBB\xBF/, '')
    .trimStart()
    .toLowerCase();
  if (text.startsWith('<!doctype html') || text.startsWith('<html')) {
    return other(
      'une page web HTML (souvent une page d’erreur ou de connexion enregistrée en .pdf)',
    );
  }
  if (text.startsWith('<svg') || (text.startsWith('<?xml') && text.includes('<svg'))) {
    return other('une image SVG');
  }
  if (text.startsWith('<?xml')) return other('un fichier XML');
  if (isMostlyText(head)) return other('un fichier texte');
  return other('un fichier d’un autre format');
}
