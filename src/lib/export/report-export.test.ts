import { describe, expect, it } from 'vitest';
import { buildReport } from '@/lib/analysis/report/build-report';
import { makeFacts } from '@/test/factories';
import { reportFilename, reportToJson, sanitizeReportForExport } from './report-export';

describe('export du rapport', () => {
  it('produit un nom de fichier sûr et daté', () => {
    const report = buildReport(makeFacts({ file: { name: 'Contrat été 2026 (v2).PDF' } }));
    expect(reportFilename(report, 'json')).toBe('pdfcheck-contrat-ete-2026-v2-2026-06-01.json');
    expect(reportFilename(report, 'pdf')).toBe('pdfcheck-contrat-ete-2026-v2-2026-06-01.pdf');
  });

  it('nomme « document » un fichier sans caractère exploitable', () => {
    const report = buildReport(makeFacts({ file: { name: '日本語.pdf' } }));
    expect(reportFilename(report, 'pdf')).toBe('pdfcheck-document-2026-06-01.pdf');
  });

  it('n’exporte jamais d’extrait du contenu du document', () => {
    const marker = 'Texte confidentiel 7f3a9c';
    const report = buildReport(makeFacts({ textSample: { pageNumber: 1, excerpt: marker } }));
    // L'extrait est bien présent dans le rapport affiché…
    expect(JSON.stringify(report)).toContain(marker);
    // … mais absent de toutes les formes exportées.
    expect(reportToJson(report)).not.toContain(marker);
    const sanitized = sanitizeReportForExport(report);
    expect(sanitized.facts.textSample).toBeNull();
    expect(
      sanitized.checks.flatMap((check) => check.findings).some((finding) => finding.excerpt),
    ).toBe(false);
    // Le rapport d'origine n'est pas modifié.
    expect(report.facts.textSample?.excerpt).toBe(marker);
  });

  it('sérialise un rapport relisible, identique au rapport hors extraits', () => {
    const report = buildReport(makeFacts());
    expect(JSON.parse(reportToJson(report))).toEqual(sanitizeReportForExport(report));
  });
});
