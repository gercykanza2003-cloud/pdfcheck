import type { CheckStatus, Finding, Grade, ResultGroup, Severity } from '../types';

/**
 * Grille de score de diagnostic — interne à PDFCheck, transparente, et jamais présentée comme un score
 * officiel de conformité ou d'accessibilité :
 * - le score part de 100 et ne porte que sur les contrôles réellement exécutés ;
 * - chaque contrôle a un poids (importance) ; seul son constat le plus grave compte :
 *   un avertissement retire 5 points par unité de poids, un problème critique 15 ;
 *   les informations, les contrôles réussis et les contrôles non vérifiés ne retirent rien ;
 * - un seul problème critique plafonne le score à 49 (note D au mieux) ;
 * - le score n'est pas calculé si le contenu est inaccessible ou si moins des deux tiers des
 *   contrôles exécutés ont pu être vérifiés : un score sur des données manquantes serait trompeur.
 */
export const SEVERITY_PENALTY: Record<Severity, number> = {
  critical: 15,
  warning: 5,
  unverified: 0,
  info: 0,
  pass: 0,
};

export const CRITICAL_SCORE_CAP = 49;

/** Part minimale de contrôles exécutés effectivement vérifiés pour publier un score. */
export const MIN_VERIFIED_SHARE = 2 / 3;

const SEVERITY_ORDER: readonly Severity[] = ['critical', 'warning', 'unverified', 'info', 'pass'];

export const CHECK_STATUS_ORDER: readonly CheckStatus[] = [
  'problem',
  'warning',
  'unverified',
  'passed',
  'not-applicable',
];

export function severityRank(severity: Severity): number {
  return SEVERITY_ORDER.indexOf(severity);
}

function worstSeverity(findings: readonly Pick<Finding, 'severity'>[]): Severity | null {
  let worst: Severity | null = null;
  for (const finding of findings) {
    if (worst === null || severityRank(finding.severity) < severityRank(worst))
      worst = finding.severity;
  }
  return worst;
}

/** Statut d'un contrôle d'après ses constats. */
export function checkStatus(findings: readonly Pick<Finding, 'severity'>[]): CheckStatus {
  if (findings.length === 0) return 'not-applicable';
  const worst = worstSeverity(findings);
  if (worst === 'critical') return 'problem';
  if (worst === 'warning') return 'warning';
  if (findings.every((finding) => finding.severity === 'unverified')) return 'unverified';
  return 'passed';
}

/** Catégorie d'affichage : problèmes détectés, avertissements ou informations. */
export function resultGroup(status: CheckStatus): ResultGroup | null {
  if (status === 'problem') return 'problems';
  if (status === 'warning') return 'warnings';
  if (status === 'passed' || status === 'unverified') return 'information';
  return null;
}

/** Points retirés par un contrôle, selon son poids et son constat le plus grave. */
export function checkPenalty(
  weight: number,
  findings: readonly Pick<Finding, 'severity'>[],
): number {
  const worst = worstSeverity(findings);
  return worst === null ? 0 : Math.round(weight * SEVERITY_PENALTY[worst] * 10) / 10;
}

export function scoreFromPenalty(totalPenalty: number, hasCritical: boolean): number {
  const score = Math.max(0, Math.round(100 - totalPenalty));
  return hasCritical ? Math.min(score, CRITICAL_SCORE_CAP) : score;
}

export function gradeFor(score: number): Grade {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'E';
}
