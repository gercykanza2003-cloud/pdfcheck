import { describe, expect, it } from 'vitest';
import { indexOfSequence, scanBytes } from './scan-bytes';

const encode = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0) & 0xff);

/** Construit un PDF minimal mais structurellement valide (offsets calculés). */
function minimalPdf(extraCatalog = '', trailerExtra = ''): string {
  const objects = [
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R ${extraCatalog}>>\nendobj\n`,
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n',
  ];
  let body = '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n';
  const offsets: number[] = [];
  for (const object of objects) {
    offsets.push(body.length);
    body += object;
  }
  const xrefOffset = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${trailerExtra}>>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return body;
}

describe('indexOfSequence', () => {
  it('trouve une séquence et respecte les bornes', () => {
    const bytes = encode('abc startxref 12');
    expect(indexOfSequence(bytes, encode('startxref'))).toBe(4);
    expect(indexOfSequence(bytes, encode('startxref'), 5)).toBe(-1);
    expect(indexOfSequence(bytes, encode('zzz'))).toBe(-1);
  });
});

describe('scanBytes', () => {
  it('analyse un PDF minimal sain', () => {
    const facts = scanBytes(encode(minimalPdf()));
    expect(facts.headerVersion).toBe('1.7');
    expect(facts.headerOffset).toBe(0);
    expect(facts.eofMarkerCount).toBe(1);
    expect(facts.trailingByteCount).toBe(0);
    expect(facts.startxrefValid).toBe(true);
    expect(facts.linearizationDictionary).toBe(false);
    expect(facts.markers.javascript).toBe(0);
    expect(facts.obfuscatedNameCount).toBe(0);
    expect(facts.encryption).toBeNull();
  });

  it('détecte un en-tête décalé et des données après %%EOF', () => {
    const facts = scanBytes(encode(`GARBAGE\n${minimalPdf()}junk`));
    expect(facts.headerOffset).toBe(8);
    expect(facts.trailingByteCount).toBe(4);
  });

  it('signale un startxref invalide', () => {
    const broken = minimalPdf().replace(/startxref\n\d+/, 'startxref\n3');
    expect(scanBytes(encode(broken)).startxrefValid).toBe(false);
  });

  it('compte les marqueurs sensibles et les noms obfusqués', () => {
    const pdf = minimalPdf(
      '/OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> /AA << /O << /S /J#61vaScript >> >> ',
    );
    const facts = scanBytes(encode(pdf));
    expect(facts.markers.openAction).toBe(1);
    expect(facts.markers.javascript).toBe(3);
    expect(facts.markers.additionalActions).toBe(1);
    expect(facts.obfuscatedNameCount).toBe(1);
  });

  it('ignore les noms présents dans les chaînes et les flux', () => {
    const pdf = minimalPdf('/Title (Un /JavaScript dans une chaîne) ').replace(
      '3 0 obj',
      '4 0 obj\n<< /Length 20 >>\nstream\n/Launch /JavaScript\nendstream\nendobj\n3 0 obj',
    );
    const facts = scanBytes(encode(pdf));
    expect(facts.markers.javascript).toBe(0);
    expect(facts.markers.launch).toBe(0);
  });

  it('lit les paramètres du dictionnaire de chiffrement', () => {
    const pdf = minimalPdf('', '/Encrypt 9 0 R ').replace(
      'xref\n',
      '9 0 obj\n<< /Filter /Standard /V 4 /R 4 /Length 128 /CF << /StdCF << /CFM /AESV2 /Length 16 >> >> >>\nendobj\nxref\n',
    );
    const facts = scanBytes(encode(pdf));
    expect(facts.markers.encrypt).toBe(1);
    expect(facts.encryption).toEqual({
      version: 4,
      revision: 4,
      keyLength: 128,
      cryptFilterMethod: 'AESV2',
    });
  });

  it('détecte un fichier sans marqueur de fin', () => {
    const truncated = minimalPdf().replace('%%EOF\n', '');
    expect(scanBytes(encode(truncated)).eofMarkerCount).toBe(0);
  });
});

describe('scanBytesAsync', () => {
  it('produit le même résultat que la version synchrone, en signalant la progression', async () => {
    const { scanBytesAsync } = await import('./scan-bytes');
    const filler = `% ${'x'.repeat(5 * 1024 * 1024)}\n`;
    const bytes = encode(
      minimalPdf('/OpenAction 3 0 R ').replace('%PDF-1.7\n', `%PDF-1.7\n${filler}`),
    );
    const progress: number[] = [];
    const facts = await scanBytesAsync(bytes, { onProgress: (ratio) => progress.push(ratio) });
    expect(facts).toEqual(scanBytes(bytes));
    expect(progress.at(-1)).toBe(1);
    expect(progress.length).toBeGreaterThan(1);
  });

  it('s’interrompt quand l’analyse est annulée', async () => {
    const { scanBytesAsync } = await import('./scan-bytes');
    const bytes = encode(`%PDF-1.7\n% ${'x'.repeat(9 * 1024 * 1024)}\n`);
    const controller = new AbortController();
    controller.abort();
    await expect(scanBytesAsync(bytes, { signal: controller.signal })).rejects.toMatchObject({
      code: 'aborted',
    });
  });
});
