import { afterEach, describe, expect, it } from 'vitest';
import { MAX_FILE_SIZE } from '@/lib/analysis/constants';
import { openDocumentCount } from '@/lib/analysis';
import { analyzeInNode } from './node-engine';
import { buildSizedPdf } from './pdf-fixtures';

afterEach(() => {
  expect(openDocumentCount()).toBe(0);
});

describe('fabrique de PDF volumineux', () => {
  it('produit un PDF valide de la taille exacte demandée', async () => {
    const bytes = await buildSizedPdf(2 * 1024 * 1024 + 7, 2);
    expect(bytes.length).toBe(2 * 1024 * 1024 + 7);
    const report = await analyzeInNode(bytes, { fileName: 'volumineux.pdf' });
    expect(report.access).toBe('opened');
    expect(report.facts.document?.pageCount).toBe(2);
  });

  it('atteint exactement la limite autorisée', async () => {
    expect((await buildSizedPdf(MAX_FILE_SIZE)).length).toBe(MAX_FILE_SIZE);
  }, 60_000);
});
