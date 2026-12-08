import { ScanSearch } from 'lucide-react';
import { CHECK_STATUS_STYLES } from '@/components/check-status';
import type { CheckStatus, Report } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';
import { reportVerdict, scoreStatement } from '@/lib/i18n/report-text';
import { formatNumber, plural } from '@/lib/utils/format';
import { GRADE_COLORS, ScoreRing } from './ScoreRing';

const COUNTERS: readonly CheckStatus[] = ['passed', 'warning', 'problem', 'unverified'];

/** Ouvre la grille de calcul avant d'y faire défiler la page. */
function revealScoreGrid() {
  const grid = document.getElementById('grille-details');
  if (grid instanceof HTMLDetailsElement) grid.open = true;
}

export function SummaryPanel({ report }: { report: Report }) {
  const { score, grade, checks, executed } = report.summary;
  return (
    <section
      aria-labelledby="summary-title"
      className="rounded-xl border border-ink-150 bg-white p-6 shadow-soft sm:p-8"
    >
      <h2 id="summary-title" className="font-sans text-base font-semibold">
        Synthèse du diagnostic
      </h2>
      <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
        {score !== null && grade !== null ? (
          <ScoreRing score={score} grade={grade} />
        ) : (
          <div className="flex size-36 shrink-0 flex-col items-center justify-center rounded-full border-[10px] border-ink-100 text-center">
            <ScanSearch className="size-7 text-ink-400" aria-hidden="true" />
            <span className="mt-1 px-2 text-xs font-semibold text-ink-500">Score non calculé</span>
          </div>
        )}
        <div className="min-w-0 text-center sm:text-left">
          <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">
            Score de diagnostic
          </p>
          {score !== null && grade !== null ? (
            <p
              className={cn(
                'mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ring-1',
                GRADE_COLORS[grade].soft,
                GRADE_COLORS[grade].text,
              )}
            >
              Note {grade} · {fr.grades[grade]}
            </p>
          ) : (
            <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-ink-50 px-3 py-1 text-sm font-semibold text-ink-700 ring-1 ring-ink-200">
              Analyse partielle
            </p>
          )}
          <p className="mt-3 font-display text-xl leading-snug font-semibold text-ink-900 sm:text-2xl">
            {reportVerdict(report)}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            {scoreStatement(report)}{' '}
            {score !== null ? (
              <a
                href="#grille"
                onClick={revealScoreGrid}
                className="font-medium text-accent-700 underline underline-offset-2"
              >
                Voir la grille de calcul
              </a>
            ) : null}
          </p>
        </div>
      </div>

      <dl className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {COUNTERS.map((status) => {
          const style = CHECK_STATUS_STYLES[status];
          const Icon = style.icon;
          return (
            <div
              key={status}
              className={cn('rounded-lg px-4 py-3 ring-1 ring-inset', style.soft, style.ring)}
            >
              <dt className={cn('flex items-center gap-1.5 text-xs font-semibold', style.text)}>
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                {fr.checkStatuses[status].counter}
              </dt>
              <dd className="mt-1">
                <span className="block font-display text-2xl font-bold text-ink-900 tabular-nums">
                  {formatNumber(checks[status])}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-600">
                  {fr.checkStatuses[status].description}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-ink-500">
        {plural(executed, 'contrôle exécuté', 'contrôles exécutés')} sur{' '}
        {formatNumber(report.checks.length)}
        {checks['not-applicable'] > 0
          ? ` · ${plural(checks['not-applicable'], 'non applicable', 'non applicables')} (aucun élément concerné)`
          : ''}
        .{' '}
        <a href="#limites" className="font-medium text-accent-700 underline underline-offset-2">
          Voir les limites du diagnostic
        </a>
      </p>
    </section>
  );
}
