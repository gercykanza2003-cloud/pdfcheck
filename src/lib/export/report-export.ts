import type { Finding, Report } from '@/lib/analysis/types';

/** Nom de fichier d'export : « pdfcheck-<document>-<AAAA-MM-JJ>.<extension> ». */
export function reportFilename(report: Report, extension: 'json' | 'pdf'): string {
  const base = report.file.name
    .replace(/\.pdf$/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .toLowerCase();
  const date = report.generatedAt.slice(0, 10);
  return `pdfcheck-${base || 'document'}-${date}.${extension}`;
}

function withoutExcerpt(finding: Finding): Finding {
  if (!finding.excerpt) return finding;
  const { excerpt: _excerpt, ...rest } = finding;
  return rest;
}

/**
 * Copie du rapport destinée à être téléchargée, donc potentiellement partagée : aucun extrait du contenu
 * du document n'y figure. Le nom du fichier, les métadonnées et les constats restent : ce sont les
 * résultats du diagnostic.
 */
export function sanitizeReportForExport(report: Report): Report {
  return {
    ...report,
    checks: report.checks.map((check) => ({
      ...check,
      findings: check.findings.map(withoutExcerpt),
    })),
    categories: report.categories.map((category) => ({
      ...category,
      findings: category.findings.map(withoutExcerpt),
    })),
    facts: { ...report.facts, textSample: null },
  };
}

export function reportToJson(report: Report): string {
  return JSON.stringify(sanitizeReportForExport(report), null, 2);
}

/** Déclenche le téléchargement d'un contenu généré localement (aucun envoi réseau). */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Libère le contenu une fois le téléchargement lancé (délai large pour les navigateurs lents).
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
