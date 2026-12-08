import { describe, expect, it } from 'vitest';
import { detectFileType } from './detect-type';

const bytes = (...values: number[]) => Uint8Array.from(values);
const text = (value: string) => Uint8Array.from(value, (char) => char.charCodeAt(0) & 0xff);

describe('detectFileType — type réel du fichier', () => {
  it('reconnaît un PDF, y compris avec des octets avant l’en-tête', () => {
    expect(detectFileType(text('%PDF-1.7\n...'))).toEqual({ kind: 'pdf', signatureOffset: 0 });
    expect(detectFileType(text(`${'x'.repeat(500)}%PDF-1.4`))).toEqual({
      kind: 'pdf',
      signatureOffset: 500,
    });
  });

  it('refuse une signature située au-delà du premier kilo-octet', () => {
    expect(detectFileType(text(`${'x'.repeat(1030)}%PDF-1.4`)).kind).toBe('other');
  });

  it('identifie les formats courants déguisés en .pdf', () => {
    const cases: Array<[Uint8Array, string]> = [
      [bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0), 'une image PNG'],
      [bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0), 'une image JPEG'],
      [text('GIF89a....'), 'une image GIF'],
      [text('RIFF\0\0\0\0WEBPVP8 '), 'une image WebP'],
      [text('\0\0\0\x18ftypheic\0\0\0\0'), 'une image HEIC ou AVIF'],
      [
        text('PK\x03\x04\x14\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0[Content_Types].xml'),
        'un document Microsoft Office (Word, Excel ou PowerPoint)',
      ],
      [
        text('PK\x03\x04\x14\0\0\0mimetypeapplication/vnd.oasis.opendocument.text'),
        'un document texte OpenDocument (.odt)',
      ],
      [text('PK\x03\x04\x14\0\0\0autre.txt'), 'une archive ZIP'],
      [
        bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1),
        'un ancien document Microsoft Office (.doc, .xls ou .ppt)',
      ],
      [text('{\\rtf1\\ansi'), 'un document RTF'],
      [text('%!PS-Adobe-3.0'), 'un fichier PostScript'],
      [
        text('  <!DOCTYPE html><html>'),
        'une page web HTML (souvent une page d’erreur ou de connexion enregistrée en .pdf)',
      ],
      [text('<?xml version="1.0"?><svg>'), 'une image SVG'],
      [text('Bonjour, ceci est une note.'), 'un fichier texte'],
      [bytes(0x00, 0x01, 0x02, 0x03, 0xfe), 'un fichier d’un autre format'],
    ];
    for (const [head, label] of cases) {
      expect(detectFileType(head)).toEqual({ kind: 'other', label });
    }
  });

  it('signale un fichier vide', () => {
    expect(detectFileType(new Uint8Array())).toEqual({ kind: 'empty' });
  });
});
