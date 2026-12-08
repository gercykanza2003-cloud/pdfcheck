/**
 * Confidentialité : ni le contenu du document, ni ses métadonnées, ni son nom ne doivent apparaître
 * dans la console, y compris sur les chemins d'erreur (fichier abîmé, contrôle en échec).
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { makeFacts } from '@/test/factories';
import { analyzeInNode } from '@/test/node-engine';
import { openDocumentCount } from './index';
import { runCheck } from './report/build-report';
import type { Check } from './types';

const MARKER = 'Confidentiel-7Q4Z';

async function buildSecretPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Titre ${MARKER}`);
  doc.setAuthor(`Auteur ${MARKER}`);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage();
  page.drawText(`Contenu ${MARKER} du document de test`, { x: 50, y: 700, size: 14, font });
  return doc.save({ useObjectStreams: false });
}

const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;
let spies: MockInstance[] = [];

beforeEach(() => {
  spies = METHODS.map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
});

afterEach(() => {
  for (const spy of spies) spy.mockRestore();
  expect(openDocumentCount()).toBe(0);
});

function logged(): string {
  return spies.flatMap((spy) => spy.mock.calls.flat().map((value) => String(value))).join('\n');
}

describe('journalisation', () => {
  it('ne journalise ni le contenu, ni les métadonnées, ni le nom du fichier analysé', async () => {
    const bytes = await buildSecretPdf();
    const report = await analyzeInNode(bytes, { fileName: `${MARKER}.pdf` });
    // L'analyse a bien lu ces données…
    expect(JSON.stringify(report)).toContain(MARKER);
    // … sans jamais les écrire dans la console.
    expect(logged()).not.toContain(MARKER);

    const truncated = bytes.slice(0, Math.floor(bytes.length * 0.6));
    await analyzeInNode(truncated, { fileName: `${MARKER}-abime.pdf` });
    expect(logged()).not.toContain(MARKER);
  });

  it('ne journalise que l’identifiant d’un contrôle en échec, jamais le message d’erreur', () => {
    const failing: Check = {
      id: 'test.echec',
      category: 'structure',
      label: 'Contrôle en échec',
      weight: 1,
      requires: [],
      run: () => {
        throw new Error(`Erreur contenant ${MARKER}`);
      },
    };
    runCheck(failing, makeFacts());
    expect(logged()).toContain('test.echec');
    expect(logged()).not.toContain(MARKER);
  });
});
