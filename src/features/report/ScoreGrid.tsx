import { CheckStatusBadge } from '@/components/check-status';
import { getCategory } from '@/lib/analysis/catalog';
import { CHECK_STATUS_ORDER } from '@/lib/analysis/report/scoring';
import type { CheckResult, Report } from '@/lib/analysis/types';
import { formatPenalty, SCORE_METHOD, scoreFormula } from '@/lib/i18n/report-text';
import { formatList, plural } from '@/lib/utils/format';

const points = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

function byImpact(a: CheckResult, b: CheckResult): number {
  return (
    b.penalty - a.penalty ||
    CHECK_STATUS_ORDER.indexOf(a.status) - CHECK_STATUS_ORDER.indexOf(b.status)
  );
}

/**
 * Grille de calcul du score : chaque contrôle réellement exécuté, son poids, son statut et les points
 * retirés. Elle rend le score entièrement vérifiable par l'utilisateur.
 */
export function ScoreGrid({ report }: { report: Report }) {
  const executed = report.checks
    .filter((check) => check.status !== 'not-applicable')
    .sort(byImpact);
  const notApplicable = report.checks.filter((check) => check.status === 'not-applicable');
  const { penaltyTotal } = report.summary;

  return (
    <section id="grille" aria-labelledby="grille-title" className="scroll-mt-24">
      <details
        id="grille-details"
        className="group rounded-xl border border-ink-150 bg-white shadow-soft"
      >
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-4 sm:px-6">
          <h2
            id="grille-title"
            className="col-start-1 row-start-1 font-sans text-base font-semibold text-ink-900"
          >
            Grille de calcul du score
          </h2>
          <span className="col-start-1 row-start-2 mt-0.5 text-sm text-ink-500">
            {plural(executed.length, 'contrôle exécuté', 'contrôles exécutés')}, avec leur poids et
            les points retirés
          </span>
          <span className="col-start-2 row-span-2 row-start-1 text-sm font-semibold text-accent-700">
            <span className="group-open:hidden">Afficher</span>
            <span className="hidden group-open:inline">Masquer</span>
          </span>
        </summary>
        <div className="border-t border-ink-100 px-5 pt-4 pb-5 sm:px-6">
          <p className="text-sm leading-relaxed text-ink-600">{SCORE_METHOD}</p>
          {/* Zone défilante sur petit écran : focusable pour rester accessible au clavier. */}
          <div
            role="region"
            aria-label="Grille de calcul, défilement horizontal"
            tabIndex={0}
            className="-mx-5 mt-4 overflow-x-auto px-5 focus-visible:outline-2 focus-visible:outline-accent-600 sm:mx-0 sm:px-0"
          >
            <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
              <caption className="sr-only">Grille de calcul du score de diagnostic</caption>
              <thead>
                <tr className="border-b border-ink-150 text-xs tracking-wide text-ink-500 uppercase">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Contrôle
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Domaine
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    Poids
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Statut
                  </th>
                  <th scope="col" className="py-2 text-right font-semibold">
                    Points retirés
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {executed.map((check) => (
                  <tr key={check.id}>
                    <th scope="row" className="py-2.5 pr-3 font-medium text-ink-900">
                      {check.label}
                    </th>
                    <td className="py-2.5 pr-3 text-ink-600">
                      {getCategory(check.category).label}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-ink-600 tabular-nums">
                      {points(check.weight)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <CheckStatusBadge status={check.status} />
                    </td>
                    <td className="py-2.5 text-right font-semibold text-ink-900 tabular-nums">
                      {formatPenalty(check.penalty)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink-200">
                  <th scope="row" colSpan={4} className="pt-3 pr-3 font-semibold text-ink-900">
                    Total des points retirés
                  </th>
                  <td className="pt-3 text-right font-bold text-ink-900 tabular-nums">
                    {formatPenalty(penaltyTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-4 rounded-lg bg-ink-25 px-4 py-3 text-sm text-ink-700 ring-1 ring-ink-150">
            {scoreFormula(report)}
          </p>
          {notApplicable.length > 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-ink-500">
              Non applicables (aucun élément concerné, hors calcul) :{' '}
              {formatList(notApplicable.map((check) => check.label.toLowerCase()))}.
            </p>
          ) : null}
        </div>
      </details>
    </section>
  );
}
