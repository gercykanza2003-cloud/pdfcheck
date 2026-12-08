import { Info, ScanSearch, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { AnalysisLimit, LimitKind } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import { formatPageList } from '@/lib/utils/format';

const LIMIT_ICONS: Record<LimitKind, LucideIcon> = {
  scope: Info,
  coverage: ScanSearch,
  error: TriangleAlert,
};

export function LimitsSection({ limits }: { limits: readonly AnalysisLimit[] }) {
  const groups = (['coverage', 'error', 'scope'] as const)
    .map((kind) => ({ kind, items: limits.filter((limit) => limit.kind === kind) }))
    .filter((group) => group.items.length > 0);
  return (
    <section
      id="limites"
      aria-labelledby="limits-title"
      className="scroll-mt-24 break-inside-avoid rounded-xl border border-ink-150 bg-ink-25 p-5 sm:p-6"
    >
      <h2 id="limits-title" className="font-sans text-base font-semibold">
        Limites du diagnostic
      </h2>
      <p className="mt-1 text-sm text-ink-600">
        Ce que ce rapport ne couvre pas. Aucune conclusion n’est tirée sur ces points.
      </p>
      <div className="mt-5 space-y-5">
        {groups.map((group) => {
          const Icon = LIMIT_ICONS[group.kind];
          return (
            <div key={group.kind}>
              <h3 className="flex items-center gap-2 font-sans text-sm font-semibold text-ink-800">
                <Icon className="size-4 text-ink-500" aria-hidden="true" />
                {fr.limitKinds[group.kind]}
              </h3>
              <ul className="mt-2 space-y-2">
                {group.items.map((limit) => (
                  <li
                    key={limit.id}
                    className="rounded-lg bg-white px-4 py-3 text-sm ring-1 ring-ink-150"
                  >
                    <p className="font-medium text-ink-900">{limit.title}</p>
                    <p className="mt-0.5 leading-relaxed text-ink-600">{limit.description}</p>
                    {limit.pages && limit.pages.length > 0 ? (
                      <p className="mt-1 text-xs text-ink-500">
                        Pages : {formatPageList(limit.pages, 15)}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
