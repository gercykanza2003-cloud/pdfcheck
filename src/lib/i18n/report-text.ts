import { CRITICAL_SCORE_CAP, SEVERITY_PENALTY } from '@/lib/analysis/report/scoring';
import type { Report } from '@/lib/analysis/types';
import { formatNumber, plural } from '@/lib/utils/format';

/**
 * Textes de synthèse partagés par le rapport affiché et le rapport PDF : une seule formulation,
 * pour que les deux supports disent exactement la même chose.
 */

export function reportVerdict(report: Report): string {
  if (report.access === 'password-required') {
    return 'Document protégé : seuls son format et sa structure ont pu être vérifiés.';
  }
  if (report.access === 'unreadable') {
    return 'Document illisible : PDF.js n’a pas pu l’ouvrir. Seule la structure du fichier a été examinée.';
  }
  const { problem, warning, unverified } = report.summary.checks;
  if (problem > 0) {
    return `${plural(problem, 'problème détecté', 'problèmes détectés')} à corriger en priorité.`;
  }
  if (warning > 0) {
    return `Aucun problème détecté, mais ${plural(warning, 'avertissement')} ${warning > 1 ? 'méritent' : 'mérite'} votre attention.`;
  }
  if (unverified > 0) {
    return `Aucun problème ni avertissement sur les points vérifiés ; ${
      unverified > 1
        ? `${formatNumber(unverified)} contrôles n’ont pas pu être vérifiés`
        : 'un contrôle n’a pas pu être vérifié'
    }.`;
  }
  return 'Aucun problème ni avertissement sur les contrôles exécutés.';
}

/** Explication du score affiché, ou de son absence. */
export function scoreStatement(report: Report): string {
  const { score, executed, penaltyTotal } = report.summary;
  if (score === null) {
    const reason =
      report.access === 'password-required'
        ? 'le contenu du document, protégé par un mot de passe, n’a pas été lu'
        : report.access === 'unreadable'
          ? 'le document n’a pas pu être ouvert'
          : 'trop de contrôles n’ont pas pu être vérifiés';
    return `Aucun score n’est calculé : ${reason}. Un score fondé sur des données manquantes serait trompeur.`;
  }
  return `Indicateur interne à PDFCheck, calculé à partir des ${formatNumber(executed)} contrôles réellement exécutés (${plural(penaltyTotal, 'point retiré', 'points retirés')}). Ce n’est ni un score officiel de conformité, ni une mesure de l’accessibilité.`;
}

export const SCORE_METHOD = `Le score part de 100. Pour chaque contrôle exécuté, seul son constat le plus grave compte : un avertissement retire ${SEVERITY_PENALTY.warning} points par unité de poids, un problème détecté ${SEVERITY_PENALTY.critical}. Les contrôles réussis, les informations et les contrôles non vérifiés ne retirent rien ; un seul problème détecté limite le score à ${CRITICAL_SCORE_CAP}. Ce score est un indicateur interne de PDFCheck : il ne mesure aucune conformité officielle (WCAG, RGAA, PDF/UA, PDF/A).`;

const points = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** « 100 − 35 = score de diagnostic 65/100 », avec le plafond éventuel. */
export function scoreFormula(report: Report): string {
  const { score, penaltyTotal, capped } = report.summary;
  if (score === null) {
    return 'Score non calculé : le contenu du document n’a pas pu être suffisamment vérifié pour qu’un score soit fiable.';
  }
  if (capped) {
    return `100 − ${points(penaltyTotal)} = ${points(Math.max(0, 100 - penaltyTotal))}, plafonné à ${CRITICAL_SCORE_CAP} en raison d’un problème détecté : score de diagnostic ${score}/100.`;
  }
  return `100 − ${points(penaltyTotal)} = score de diagnostic ${score}/100.`;
}

export function formatPenalty(value: number): string {
  return value > 0 ? `−${points(value)}` : '0';
}
