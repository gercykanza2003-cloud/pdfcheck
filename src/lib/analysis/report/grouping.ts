import { CATEGORIES } from '../catalog';
import type { CategoryId, CheckResult, Finding, ResultGroup } from '../types';
import { resultGroup } from './scoring';

export const RESULT_GROUPS: readonly ResultGroup[] = ['problems', 'warnings', 'information'];

const categoryRank = (id: CategoryId) => CATEGORIES.findIndex((category) => category.id === id);

/** Ordre de lecture : contrôles les plus coûteux d'abord, puis dans l'ordre des domaines. */
function byImpact(a: CheckResult, b: CheckResult): number {
  return b.penalty - a.penalty || categoryRank(a.category) - categoryRank(b.category);
}

/**
 * Répartit les contrôles exécutés en trois catégories de résultats (problèmes détectés, avertissements,
 * informations). Les contrôles non applicables n'apparaissent dans aucune.
 */
export function groupCheckResults(
  checks: readonly CheckResult[],
): Record<ResultGroup, CheckResult[]> {
  const groups: Record<ResultGroup, CheckResult[]> = {
    problems: [],
    warnings: [],
    information: [],
  };
  for (const check of checks) {
    const group = resultGroup(check.status);
    if (group) groups[group].push(check);
  }
  for (const group of RESULT_GROUPS) groups[group].sort(byImpact);
  return groups;
}

/** Tous les contrôles, dans l'ordre des domaines puis du registre. */
export function checksByDomain(checks: readonly CheckResult[]): CheckResult[] {
  return checks
    .map((check, index) => ({ check, index }))
    .sort(
      (a, b) =>
        categoryRank(a.check.category) - categoryRank(b.check.category) || a.index - b.index,
    )
    .map(({ check }) => check);
}

/** Contrôles non vérifiés pour une même raison, avec la même recommandation. */
export interface UnverifiedBatch {
  /** Constat représentatif : raison et recommandation communes. */
  finding: Finding;
  checks: CheckResult[];
}

/** Taille minimale d'un regroupement : en dessous, chaque contrôle reste présenté séparément. */
const MIN_BATCH = 3;

/**
 * Regroupe les contrôles non vérifiés qui partagent exactement la même raison et la même
 * recommandation (document protégé, illisible…) pour ne pas répéter la même explication.
 * Les autres contrôles sont rendus tels quels, dans leur ordre d'origine.
 */
export function batchUnverified(checks: readonly CheckResult[]): {
  batches: UnverifiedBatch[];
  others: CheckResult[];
} {
  const byReason = new Map<string, UnverifiedBatch>();
  for (const check of checks) {
    const [finding] = check.findings;
    if (check.status !== 'unverified' || check.findings.length !== 1 || !finding) continue;
    const key = `${finding.message}\u0000${finding.recommendation ?? ''}`;
    const batch = byReason.get(key) ?? { finding, checks: [] };
    batch.checks.push(check);
    byReason.set(key, batch);
  }
  const batches = [...byReason.values()].filter((batch) => batch.checks.length >= MIN_BATCH);
  const batched = new Set(batches.flatMap((batch) => batch.checks));
  return { batches, others: checks.filter((check) => !batched.has(check)) };
}
