import { CATEGORIES } from '../catalog';
import { CHECKS } from '../checks/registry';
import { missingRequirement } from '../checks/requirements';
import { ENGINE_VERSION } from '../constants';
import type {
  CategoryResult,
  Check,
  CheckResult,
  CheckStatus,
  Finding,
  FindingDraft,
  PdfFacts,
  Report,
  Severity,
} from '../types';
import { identifyLimits } from './limits';
import {
  checkPenalty,
  checkStatus,
  CRITICAL_SCORE_CAP,
  gradeFor,
  MIN_VERIFIED_SHARE,
  scoreFromPenalty,
  severityRank,
} from './scoring';

/** Piste d'action pour un point non vérifié, selon la raison la plus probable. */
function unverifiedAdvice(facts: PdfFacts): string {
  if (facts.access === 'password-required') {
    return 'Relancez l’analyse et saisissez le mot de passe du document pour vérifier ce point.';
  }
  if (facts.access === 'unreadable') {
    return 'Réparez ou réexportez le fichier depuis son logiciel d’origine, puis relancez l’analyse.';
  }
  return 'Relancez l’analyse ; si ce point reste non vérifié, le fichier est probablement endommagé à cet endroit.';
}

function bySeverity(a: Finding, b: Finding): number {
  return severityRank(a.severity) - severityRank(b.severity) || (b.penalty ?? 0) - (a.penalty ?? 0);
}

/**
 * Exécute un contrôle. Si une donnée requise manque, le contrôle n'est pas exécuté : il produit un
 * résultat « non vérifié » qui en donne la raison, plutôt qu'une conclusion sur des données absentes.
 */
export function runCheck(check: Check, facts: PdfFacts): Finding[] {
  let drafts: FindingDraft[];
  const missing = check.requires
    .map((requirement) => missingRequirement(facts, requirement))
    .find(Boolean);
  if (missing) {
    drafts = [
      {
        severity: 'unverified',
        title: 'Vérification impossible',
        message: missing,
      },
    ];
  } else {
    try {
      drafts = check.run(facts);
    } catch (error) {
      // Seuls l'identifiant du contrôle et le type d'erreur sont journalisés : jamais de contenu.
      console.error(
        `Contrôle « ${check.id} » en échec (${error instanceof Error ? error.name : 'erreur'})`,
      );
      drafts = [
        {
          severity: 'unverified',
          title: 'Contrôle interrompu',
          message: 'Une erreur interne a empêché ce contrôle : aucun résultat n’est affirmé.',
        },
      ];
    }
  }
  const findings: Finding[] = drafts.map((draft) => ({
    ...draft,
    // Tout point non vérifié indique comment le vérifier.
    recommendation:
      draft.recommendation ??
      (draft.severity === 'unverified' ? unverifiedAdvice(facts) : undefined),
    checkId: check.id,
    category: check.category,
  }));

  // Seul le constat le plus grave du contrôle porte la pénalité, pour qu'elle ne compte qu'une fois.
  const penalty = checkPenalty(check.weight, findings);
  if (penalty > 0) {
    const worst = findings.reduce((a, b) =>
      severityRank(b.severity) < severityRank(a.severity) ? b : a,
    );
    worst.penalty = penalty;
  }
  return findings.sort(bySeverity);
}

const round = (value: number) => Math.round(value * 10) / 10;

export function buildReport(facts: PdfFacts, checks: readonly Check[] = CHECKS): Report {
  const results: CheckResult[] = checks.map((check) => {
    const findings = runCheck(check, facts);
    return {
      id: check.id,
      label: check.label,
      category: check.category,
      weight: check.weight,
      status: checkStatus(findings),
      penalty: findings.reduce((total, finding) => total + (finding.penalty ?? 0), 0),
      findings,
    };
  });

  const categories: CategoryResult[] = CATEGORIES.map((category) => {
    const inCategory = results.filter((result) => result.category === category.id);
    return {
      id: category.id,
      applicable: inCategory.some((result) => result.status !== 'not-applicable'),
      penalty: round(inCategory.reduce((total, result) => total + result.penalty, 0)),
      findings: inCategory.flatMap((result) => result.findings).sort(bySeverity),
    };
  });

  const statusCounts: Record<CheckStatus, number> = {
    passed: 0,
    warning: 0,
    problem: 0,
    unverified: 0,
    'not-applicable': 0,
  };
  for (const result of results) statusCounts[result.status]++;

  const findingCounts: Record<Severity, number> = {
    critical: 0,
    warning: 0,
    unverified: 0,
    info: 0,
    pass: 0,
  };
  for (const result of results) {
    for (const finding of result.findings) findingCounts[finding.severity]++;
  }

  // Grille : uniquement les contrôles réellement exécutés. Pas de score sur un contenu inaccessible,
  // ni quand trop de contrôles exécutés n'ont pas pu être vérifiés.
  const executed = results.length - statusCounts['not-applicable'];
  const verified = executed - statusCounts.unverified;
  const scorable =
    facts.access === 'opened' && executed > 0 && verified / executed >= MIN_VERIFIED_SHARE;
  const penaltyTotal = round(results.reduce((total, result) => total + result.penalty, 0));
  const hasProblem = statusCounts.problem > 0;
  const score = scorable ? scoreFromPenalty(penaltyTotal, hasProblem) : null;

  return {
    schemaVersion: 3,
    engineVersion: ENGINE_VERSION,
    generatedAt: facts.analysis.analyzedAt,
    file: facts.file,
    access: facts.access,
    summary: {
      score,
      grade: score === null ? null : gradeFor(score),
      checks: statusCounts,
      executed,
      penaltyTotal,
      capped: score !== null && hasProblem && Math.round(100 - penaltyTotal) > CRITICAL_SCORE_CAP,
      findings: findingCounts,
    },
    checks: results,
    categories,
    limits: identifyLimits(facts),
    facts,
  };
}
