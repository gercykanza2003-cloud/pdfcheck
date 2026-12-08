/**
 * Le rapport PDF est généré pour de vrais diagnostics, puis relu : par PDF.js (texte, structure,
 * signets) et par le moteur de PDFCheck lui-même, qui ne doit y trouver aucun problème.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDocumentCount } from '@/lib/analysis';
import type { CheckStatus, Report } from '@/lib/analysis/types';
import { buildCorruptedPdfs, buildRichPdf, buildTextPdf } from '@/test/pdf-fixtures';
import { analyzeInNode, readReportFonts } from '@/test/node-engine';
import { inspectPdf } from '@/test/pdf-inspect';
import { generatePdfReport } from './index';

const GENERATED_AT = new Date('2026-12-02T10:30:00Z');
const fixture = (name: string) =>
  readFile(path.join(import.meta.dirname, '../../../../e2e/fixtures', name));
const flat = (text: string) => text.replace(/\s+/g, ' ');

function statusOf(report: Report, id: string): CheckStatus | undefined {
  return report.checks.find((check) => check.id === id)?.status;
}

afterEach(() => {
  expect(openDocumentCount()).toBe(0);
});

describe('rapport PDF', () => {
  it('reprend la date, le fichier, les contrôles effectués, les résultats et les limites', async () => {
    const source = await analyzeInNode(await buildTextPdf(2), {
      fileName: 'Rapport annuel 2026.pdf',
    });
    expect(source.facts.textSample?.excerpt).toContain('contenu de démonstration');

    const bytes = await generatePdfReport(source, await readReportFonts(), GENERATED_AT);
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe('%PDF-');

    const { pages, outline, structureRoles } = await inspectPdf(bytes);
    const text = flat(pages.join('\n'));
    for (const expected of [
      'Rapport de diagnostic',
      'Rapport annuel 2026.pdf',
      'Généré le 2 décembre 2026',
      'Date de l’analyse',
      'Document analysé',
      'Synthèse',
      'Score de diagnostic'.toUpperCase(),
      'Problèmes détectés',
      'Avertissements',
      'Informations',
      'Contrôles effectués et grille de calcul',
      'Limites du diagnostic',
      'aucune conformité officielle',
      `Page 1 sur ${pages.length}`,
    ]) {
      expect(text).toContain(expected);
    }
    // Chaque contrôle du moteur figure dans la grille, avec son statut.
    for (const check of source.checks) expect(text).toContain(check.label);
    // Chaque limite du diagnostic est reprise.
    for (const limit of source.limits) expect(text).toContain(flat(limit.title));
    // Aucun extrait du contenu du document analysé.
    expect(text).not.toContain('contenu de démonstration');

    expect(outline).toEqual(
      expect.arrayContaining([
        'Document analysé',
        'Synthèse',
        'Limites du diagnostic',
        'À propos de ce rapport',
      ]),
    );
    expect(structureRoles).toEqual(
      expect.arrayContaining(['H1', 'H2', 'H3', 'P', 'Table', 'TR', 'TH', 'TD']),
    );
  });

  it('passe les contrôles de PDFCheck sans problème détecté', async () => {
    const source = await analyzeInNode(await buildRichPdf(), { fileName: 'riche.pdf' });
    const bytes = await generatePdfReport(source, await readReportFonts(), GENERATED_AT);
    const selfCheck = await analyzeInNode(bytes, { fileName: 'rapport.pdf' });

    expect(selfCheck.access).toBe('opened');
    expect(selfCheck.summary.checks.problem).toBe(0);
    for (const id of [
      'metadata.title',
      'metadata.author',
      'accessibility.language',
      'accessibility.tagged',
      'accessibility.display-title',
      'fonts.embedding',
      'content.text-extraction',
      'content.pages-without-text',
    ]) {
      expect({ id, status: statusOf(selfCheck, id) }).toEqual({ id, status: 'passed' });
    }
  });

  it('produit un rapport partiel pour un document protégé', async () => {
    const source = await analyzeInNode(await fixture('protege-aes256.pdf'), {
      fileName: 'protege.pdf',
      requestPassword: async () => null,
    });
    expect(source.access).toBe('password-required');
    const { pages } = await inspectPdf(
      await generatePdfReport(source, await readReportFonts(), GENERATED_AT),
    );
    const text = flat(pages.join('\n'));
    expect(text).toContain('Non calculé');
    expect(text).toContain('Protégé par un mot de passe');
    expect(text).toContain('Non vérifié');
  });

  it('produit un rapport pour un document illisible', async () => {
    const { truncated } = await buildCorruptedPdfs();
    const source = await analyzeInNode(truncated, { fileName: 'abime.pdf' });
    const { pages } = await inspectPdf(
      await generatePdfReport(source, await readReportFonts(), GENERATED_AT),
    );
    expect(flat(pages.join('\n'))).toContain('abime.pdf');
  });

  it('remplace les caractères absents de la police sans échouer', async () => {
    const source = await analyzeInNode(await buildTextPdf(1), { fileName: '報告書 été.pdf' });
    const { pages } = await inspectPdf(
      await generatePdfReport(source, await readReportFonts(), GENERATED_AT),
    );
    expect(flat(pages.join('\n'))).toContain('??? été.pdf');
  });
});
