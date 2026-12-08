import { runCheck as runWithRequirements } from '../report/build-report';
import type { Check, Finding, PdfFacts } from '../types';

/** Exécute un contrôle par son identifiant, avec la gestion des données requises (« non vérifié »). */
export function runCheck(checks: readonly Check[], id: string, facts: PdfFacts): Finding[] {
  const check = checks.find((candidate) => candidate.id === id);
  if (!check) throw new Error(`Contrôle introuvable : ${id}`);
  return runWithRequirements(check, facts);
}

export function severities(findings: readonly Pick<Finding, 'severity'>[]): string[] {
  return findings.map((finding) => finding.severity);
}

/** Remplace les espaces insécables (utilisées entre nombre et unité) par des espaces simples. */
export function plain(text: string | undefined): string {
  return (text ?? '').replace(/[  ]/g, ' ');
}
