/**
 * Le résumé enregistrable d'une analyse ne contient que ce que la liste blanche autorise : de vrais PDF,
 * truffés d'un marqueur dans chaque zone de contenu, passent par le moteur sous Node puis par
 * toAnalysisRecord. Le marqueur ne doit jamais ressortir.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { afterEach, describe, expect, it } from 'vitest';
import { openDocumentCount } from '@/lib/analysis';
import type { Report } from '@/lib/analysis/types';
import { buildCorruptedPdfs, buildRichPdf } from '@/test/pdf-fixtures';
import { analyzeInNode } from '@/test/node-engine';
import { FORBIDDEN_RECORD_KEYS, toAnalysisRecord, type AnalysisRecord } from './analysis-record';

const MARKER = 'Secret8K2W';

async function buildSecretPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Titre ${MARKER}`);
  doc.setAuthor(`Auteur ${MARKER}`);
  doc.setSubject(`Sujet ${MARKER}`);
  doc.setKeywords([`mot-${MARKER}`]);
  doc.setCreator(`Créateur ${MARKER}`);
  doc.setProducer(`Producteur ${MARKER}`);
  doc.setLanguage('fr-FR');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText(`Contenu confidentiel ${MARKER} et https://${MARKER}.example/dossier`, {
    x: 50,
    y: 780,
    size: 12,
    font,
  });
  const link = doc.context.register(
    doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [50, 700, 250, 720],
      Border: [0, 0, 0],
      A: { S: 'URI', URI: PDFString.of(`https://${MARKER}.example/lien`) },
    }),
  );
  page.node.set(PDFName.of('Annots'), doc.context.obj([link]));
  await doc.attach(new TextEncoder().encode(MARKER), `piece-${MARKER}.txt`, {
    mimeType: 'text/plain',
  });
  return doc.save({ useObjectStreams: false });
}

const fixture = (name: string) =>
  readFile(path.join(import.meta.dirname, '../../../e2e/fixtures', name));

function keyPaths(value: unknown, prefix = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => keyPaths(item, `${prefix}[]`));
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...allKeys(child)]);
}

afterEach(() => {
  expect(openDocumentCount()).toBe(0);
});

describe('toAnalysisRecord', () => {
  it('ne laisse passer ni le texte, ni les métadonnées, ni les liens, ni les noms de fichier', async () => {
    const report = await analyzeInNode(await buildSecretPdf(), {
      fileName: `dossier-${MARKER}.pdf`,
    });
    // Le marqueur est bien lu par le moteur : le test a un sens.
    expect(JSON.stringify(report)).toContain(MARKER);

    const record = toAnalysisRecord(report);
    const serialized = JSON.stringify(record);
    expect(serialized.toLowerCase()).not.toContain(MARKER.toLowerCase());
    expect(
      allKeys(record).filter((key) => (FORBIDDEN_RECORD_KEYS as readonly string[]).includes(key)),
    ).toEqual([]);
  });

  it('a exactement la forme prévue (toute nouvelle donnée doit être une décision explicite)', async () => {
    const record = toAnalysisRecord(await analyzeInNode(await buildRichPdf()));
    const shape = [...new Set(keyPaths(record))].sort();
    expect(shape).toEqual(
      [
        'access',
        'analyzedAt',
        'checks[].affectedPages',
        'checks[].id',
        'checks[].penalty',
        'checks[].severityCounts.critical',
        'checks[].severityCounts.info',
        'checks[].severityCounts.pass',
        'checks[].severityCounts.unverified',
        'checks[].severityCounts.warning',
        'checks[].status',
        'document.encrypted',
        'document.linearized',
        'document.pageCount',
        'document.pdfVersion',
        'document.sha256',
        'document.sizeBytes',
        'document.tagged',
        'engineVersion',
        'limits[].affectedPages',
        'limits[].id',
        'limits[].kind',
        'passwordUsed',
        'recordVersion',
        'reportSchemaVersion',
        'summary.capped',
        'summary.checks.not-applicable',
        'summary.checks.passed',
        'summary.checks.problem',
        'summary.checks.unverified',
        'summary.checks.warning',
        'summary.executed',
        'summary.grade',
        'summary.score',
        'summary.severityCounts.critical',
        'summary.severityCounts.info',
        'summary.severityCounts.pass',
        'summary.severityCounts.unverified',
        'summary.severityCounts.warning',
      ].sort(),
    );
  });

  it('reprend fidèlement les résultats du rapport', async () => {
    const report = await analyzeInNode(await buildRichPdf());
    const record = toAnalysisRecord(report);
    expect(record).toMatchObject<Partial<AnalysisRecord>>({
      recordVersion: 1,
      reportSchemaVersion: report.schemaVersion,
      engineVersion: report.engineVersion,
      analyzedAt: report.generatedAt,
      access: 'opened',
      passwordUsed: false,
    });
    expect(record.document).toEqual({
      sizeBytes: report.file.size,
      sha256: report.file.sha256,
      pageCount: 3,
      pdfVersion: '1.7',
      encrypted: false,
      tagged: false,
      linearized: false,
    });
    expect(record.summary.score).toBe(report.summary.score);
    expect(record.summary.grade).toBe(report.summary.grade);
    expect(record.summary.checks).toEqual(report.summary.checks);
    expect(record.summary.severityCounts).toEqual(report.summary.findings);
    expect(record.checks.map((check) => [check.id, check.status, check.penalty])).toEqual(
      report.checks.map((check) => [check.id, check.status, check.penalty]),
    );
    for (const [index, check] of record.checks.entries()) {
      const total = Object.values(check.severityCounts).reduce((sum, count) => sum + count, 0);
      expect(total).toBe(report.checks[index]?.findings.length);
    }
    expect(record.limits.map((limit) => limit.id)).toEqual(report.limits.map((limit) => limit.id));
  });

  it('garde inconnu ce qui n’a pas pu être lu (document protégé, document illisible)', async () => {
    const locked = toAnalysisRecord(await analyzeInNode(await fixture('protege-aes256.pdf')));
    expect(locked.access).toBe('password-required');
    expect(locked.summary.score).toBeNull();
    expect(locked.document).toMatchObject({
      pageCount: null,
      encrypted: true,
      tagged: null,
      linearized: null,
    });

    const { headerOnly } = await buildCorruptedPdfs();
    const unreadable = toAnalysisRecord(await analyzeInNode(headerOnly));
    expect(unreadable.access).toBe('unreadable');
    expect(unreadable.document).toMatchObject({
      pageCount: null,
      encrypted: null,
      tagged: null,
      linearized: null,
    });
  });

  it('écarte une valeur qui ne respecte pas son format au lieu de la transmettre', async () => {
    const report = await analyzeInNode(await buildRichPdf());
    const altered: Report = {
      ...report,
      file: { ...report.file, sha256: `Empreinte ${MARKER}` },
      facts: {
        ...report.facts,
        document: report.facts.document && { ...report.facts.document, pdfVersion: MARKER },
      },
    };
    const record = toAnalysisRecord(altered);
    expect(record.document.sha256).toBeNull();
    expect(record.document.pdfVersion).toBeNull();

    const [first, ...rest] = report.checks;
    if (!first) throw new Error('Rapport sans contrôle');
    const withBadId: Report = { ...report, checks: [{ ...first, id: `Titre ${MARKER}` }, ...rest] };
    expect(() => toAnalysisRecord(withBadId)).toThrow('Identifiant inattendu dans le rapport.');
    expect(() => toAnalysisRecord(withBadId)).not.toThrow(MARKER);
  });
});
