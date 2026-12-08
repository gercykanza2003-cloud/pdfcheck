'use client';

import { useMemo, useState } from 'react';
import { CHECK_STATUS_STYLES } from '@/components/check-status';
import { CATEGORIES, getCategory } from '@/lib/analysis/catalog';
import { batchUnverified, groupCheckResults, RESULT_GROUPS } from '@/lib/analysis/report/grouping';
import type { CategoryId, CheckResult, Report, ResultGroup } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';
import { formatNumber } from '@/lib/utils/format';
import { CheckCard, PassedCheckRow, UnverifiedBatchCard } from './CheckCard';

const GROUP_STYLE = {
  problems: CHECK_STATUS_STYLES.problem,
  warnings: CHECK_STATUS_STYLES.warning,
  information: CHECK_STATUS_STYLES.passed,
} as const;

type GroupFilter = 'all' | ResultGroup;

function GroupHeading({ group, count }: { group: ResultGroup; count: number }) {
  const style = GROUP_STYLE[group];
  const Icon = style.icon;
  return (
    <div className="border-b border-ink-150 pb-3">
      <h3 id={`groupe-${group}`} className="flex items-center gap-2.5 text-lg font-semibold">
        <Icon className={cn('size-5', style.iconColor)} aria-hidden="true" />
        {fr.resultGroups[group].label}
        <span className="rounded-full bg-ink-100 px-2 text-sm font-semibold text-ink-700 tabular-nums">
          {formatNumber(count)}
        </span>
      </h3>
      <p className="mt-1 text-sm text-ink-500">{fr.resultGroups[group].description}</p>
    </div>
  );
}

function InformationGroup({
  checks,
  showPenalty,
}: {
  checks: readonly CheckResult[];
  showPenalty: boolean;
}) {
  const { batches, others } = batchUnverified(
    checks.filter((check) => check.status === 'unverified'),
  );
  const passed = checks.filter((check) => check.status === 'passed');
  return (
    <div className="mt-4 space-y-3">
      {batches.map((batch) => (
        <UnverifiedBatchCard key={batch.checks[0]?.id} batch={batch} />
      ))}
      {others.map((check) => (
        <CheckCard key={check.id} result={check} showPenalty={showPenalty} />
      ))}
      {passed.length > 0 ? (
        <details open className="group rounded-xl border border-ink-150 bg-white shadow-soft">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-sm font-semibold text-ink-900">
            <span>
              {fr.checkStatuses.passed.counter} ({formatNumber(passed.length)})
            </span>
            <span className="text-accent-700">
              <span className="group-open:hidden">Afficher</span>
              <span className="hidden group-open:inline">Masquer</span>
            </span>
          </summary>
          <ul className="divide-y divide-ink-100 border-t border-ink-100">
            {passed.map((check) => (
              <PassedCheckRow key={check.id} result={check} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** Résultats classés en trois catégories : problèmes détectés, avertissements, informations. */
export function ResultsSection({ report }: { report: Report }) {
  const [filter, setFilter] = useState<GroupFilter>('all');
  const [domain, setDomain] = useState<CategoryId | 'all'>('all');
  const showPenalty = report.summary.score !== null;

  const groups = useMemo(() => groupCheckResults(report.checks), [report]);
  const domains = useMemo(
    () =>
      CATEGORIES.filter((category) =>
        report.checks.some(
          (check) => check.category === category.id && check.status !== 'not-applicable',
        ),
      ),
    [report],
  );

  const visible = (group: ResultGroup) =>
    groups[group].filter((check) => domain === 'all' || check.category === domain);
  const shownGroups = RESULT_GROUPS.filter((group) => filter === 'all' || filter === group);
  const total = RESULT_GROUPS.reduce((sum, group) => sum + groups[group].length, 0);
  const options: ReadonlyArray<{ value: GroupFilter; label: string; count: number }> = [
    { value: 'all', label: 'Tous', count: total },
    ...RESULT_GROUPS.map((group) => ({
      value: group,
      label: fr.resultGroups[group].label,
      count: groups[group].length,
    })),
  ];

  return (
    <section aria-labelledby="results-title" className="space-y-6">
      <div className="space-y-4">
        <h2 id="results-title" className="font-sans text-base font-semibold">
          Résultats des contrôles
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filtrer par catégorie de résultat"
            className="flex flex-wrap gap-2"
          >
            {options.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(option.value)}
                  disabled={option.count === 0 && option.value !== 'all'}
                  className={cn(
                    'inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors',
                    active
                      ? 'border-ink-900 bg-ink-900 text-white'
                      : 'border-ink-200 bg-white text-ink-700 hover:border-ink-300 hover:bg-ink-25',
                    'disabled:cursor-not-allowed disabled:opacity-45',
                  )}
                >
                  {option.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-xs tabular-nums',
                      active ? 'bg-white/15 text-white' : 'bg-ink-100 text-ink-600',
                    )}
                  >
                    {formatNumber(option.count)}
                  </span>
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-600">
            <span className="shrink-0">Domaine</span>
            <select
              value={domain}
              onChange={(event) => setDomain(event.target.value as CategoryId | 'all')}
              className="h-9 min-w-0 flex-1 rounded-lg border border-ink-200 bg-white px-2.5 text-base font-medium text-ink-900 sm:flex-none sm:text-sm"
            >
              <option value="all">Tous les domaines</option>
              {domains.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-10">
        {shownGroups.map((group) => {
          const checks = visible(group);
          return (
            <section key={group} aria-labelledby={`groupe-${group}`} className="scroll-mt-24">
              <GroupHeading group={group} count={checks.length} />
              {checks.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-ink-200 px-5 py-4 text-sm text-ink-500">
                  {domain === 'all'
                    ? fr.resultGroups[group].empty
                    : `Aucun résultat dans le domaine « ${getCategory(domain).label} ».`}
                </p>
              ) : group === 'information' ? (
                <InformationGroup checks={checks} showPenalty={showPenalty} />
              ) : (
                <div className="mt-4 space-y-3">
                  {checks.map((check) => (
                    <CheckCard key={check.id} result={check} showPenalty={showPenalty} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
