import { BookOpen, Lightbulb } from 'lucide-react';
import Link from 'next/link';
import { CHECK_STATUS_STYLES, CheckStatusBadge } from '@/components/check-status';
import { SeverityBadge } from '@/components/severity';
import { Badge } from '@/components/ui/Badge';
import { getGuide, GUIDE_FOR_CHECK, guidePath } from '@/content/guides';
import { getCategory } from '@/lib/analysis/catalog';
import type { UnverifiedBatch } from '@/lib/analysis/report/grouping';
import type { CheckResult, Finding } from '@/lib/analysis/types';
import { cn } from '@/lib/utils/cn';
import { formatPageList, plural } from '@/lib/utils/format';

const HEURISTIC_HINT =
  'Constat issu d’une lecture directe des octets du fichier : fiable dans la grande majorité des cas, mais non garanti.';

function Recommendation({ text }: { text: string }) {
  return (
    <div className="mt-4 flex gap-2.5 rounded-lg bg-accent-50/70 px-3.5 py-3 text-sm leading-relaxed text-ink-700 ring-1 ring-accent-100">
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-600" aria-hidden="true" />
      <p>
        <span className="font-semibold text-ink-900">Recommandation&nbsp;: </span>
        {text}
      </p>
    </div>
  );
}

/**
 * Lien vers le guide qui explique le constat. Navigation interne : le rapport, gardé en mémoire par la
 * session d'analyse, est toujours là au retour.
 */
function GuideLink({ checkId }: { checkId: string }) {
  const slug = GUIDE_FOR_CHECK[checkId];
  if (!slug) return null;
  const guide = getGuide(slug);
  return (
    <p className="mt-4 text-sm">
      <Link
        href={guidePath(guide.slug)}
        className="inline-flex items-center gap-1.5 font-semibold text-accent-700 hover:underline"
      >
        <BookOpen className="size-4 shrink-0" aria-hidden="true" />
        Guide : {guide.shortTitle}
      </Link>
    </p>
  );
}

function FindingBody({ finding }: { finding: Finding }) {
  return (
    <>
      <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-600">{finding.message}</p>
      {finding.pages && finding.pages.length > 0 ? (
        <p className="mt-3 text-sm text-ink-600">
          <span className="font-semibold text-ink-800">
            {finding.pages.length > 1 ? 'Pages concernées' : 'Page concernée'}&nbsp;:
          </span>{' '}
          {formatPageList(finding.pages, 20)}
        </p>
      ) : null}
      {finding.details && finding.details.length > 0 ? (
        <ul className="mt-3 space-y-1 rounded-lg border border-ink-100 bg-ink-25 px-3.5 py-2.5 text-sm text-ink-700">
          {finding.details.map((detail, index) => (
            <li key={index} className="break-words">
              {detail}
            </li>
          ))}
        </ul>
      ) : null}
      {finding.excerpt ? <Excerpt excerpt={finding.excerpt} /> : null}
    </>
  );
}

/** Extrait du contenu : affiché à l'écran uniquement, jamais inclus dans les rapports téléchargés. */
function Excerpt({
  excerpt,
  compact = false,
}: {
  excerpt: NonNullable<Finding['excerpt']>;
  compact?: boolean;
}) {
  return (
    <figure
      className={cn(
        'break-words',
        compact
          ? 'mt-1 text-xs text-ink-500'
          : 'mt-3 rounded-lg border border-ink-100 bg-ink-25 px-3.5 py-2.5 text-sm',
      )}
    >
      <figcaption
        className={compact ? 'inline font-semibold' : 'text-xs font-semibold text-ink-500'}
      >
        Extrait de la page {excerpt.pageNumber}
        {compact ? ' : ' : ' (affiché ici uniquement, jamais inclus dans les rapports téléchargés)'}
      </figcaption>
      <blockquote className={compact ? 'inline' : 'mt-1 text-ink-700'}>
        « {excerpt.text} »
      </blockquote>
    </figure>
  );
}

/**
 * Résultat d'un contrôle : nom du contrôle, statut, explication et recommandation.
 * Les constats secondaires du même contrôle sont listés en dessous.
 */
export function CheckCard({ result, showPenalty }: { result: CheckResult; showPenalty: boolean }) {
  const [primary, ...others] = result.findings;
  if (!primary) return null;
  const style = CHECK_STATUS_STYLES[result.status];
  return (
    <article
      aria-labelledby={`controle-${result.id}`}
      className={cn(
        'animate-fade-in break-inside-avoid rounded-xl border border-l-[3px] border-ink-150 bg-white p-5 shadow-soft sm:p-6',
        style.border,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <CheckStatusBadge status={result.status} />
        <Badge tone="neutral">{getCategory(result.category).label}</Badge>
        {showPenalty && result.penalty > 0 ? (
          <Badge tone="neutral" title="Points retirés au score de diagnostic par ce contrôle">
            −{result.penalty.toLocaleString('fr-FR')}&nbsp;pts
          </Badge>
        ) : null}
        {result.findings.some((finding) => finding.heuristic) ? (
          <Badge tone="neutral" title={HEURISTIC_HINT}>
            Détection heuristique
          </Badge>
        ) : null}
      </div>
      <h4
        id={`controle-${result.id}`}
        className="mt-3 font-sans text-xs font-semibold tracking-wide text-ink-500 uppercase"
      >
        {result.label}
      </h4>
      <p className="mt-1 font-sans text-base font-semibold text-ink-900">{primary.title}</p>
      <FindingBody finding={primary} />
      {primary.recommendation ? <Recommendation text={primary.recommendation} /> : null}

      {others.length > 0 ? (
        <ul className="mt-5 space-y-4 border-t border-ink-100 pt-4">
          {others.map((finding, index) => (
            <li key={index}>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={finding.severity} />
                <p className="text-sm font-semibold text-ink-900">{finding.title}</p>
              </div>
              <FindingBody finding={finding} />
              {finding.recommendation ? <Recommendation text={finding.recommendation} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <GuideLink checkId={result.id} />
    </article>
  );
}

/** Contrôle réussi, présenté de façon compacte (aucune action nécessaire sauf mention contraire). */
export function PassedCheckRow({ result }: { result: CheckResult }) {
  const advice = [
    ...new Set(
      result.findings.flatMap((finding) =>
        finding.recommendation ? [finding.recommendation] : [],
      ),
    ),
  ];
  return (
    <li className="flex gap-3 px-5 py-4">
      <CheckStatusBadge status={result.status} className="mt-0.5 h-fit" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-900">
          {result.label}
          <span className="font-normal text-ink-500"> · {getCategory(result.category).label}</span>
        </p>
        {result.findings.map((finding, index) => (
          <div key={index} className="mt-1 text-sm leading-relaxed text-ink-600">
            <p>
              <span className="font-medium text-ink-800">{finding.title}</span>
              {finding.message ? <> — {finding.message}</> : null}
            </p>
            {finding.details && finding.details.length > 0 ? (
              <p className="mt-0.5 text-xs break-words text-ink-500">
                {finding.details.join(' · ')}
              </p>
            ) : null}
            {finding.excerpt ? <Excerpt excerpt={finding.excerpt} compact /> : null}
          </div>
        ))}
        <p className="mt-1 text-xs text-ink-500">
          <span className="font-semibold">Recommandation&nbsp;:</span>{' '}
          {advice.length > 0 ? advice.join(' ') : 'aucune correction nécessaire.'}
        </p>
      </div>
    </li>
  );
}

/** Contrôles non vérifiés pour une même raison : une seule explication, une seule recommandation. */
export function UnverifiedBatchCard({ batch }: { batch: UnverifiedBatch }) {
  const id = `lot-${batch.checks[0]?.id ?? 'non-verifies'}`;
  return (
    <article
      aria-labelledby={id}
      className={cn(
        'animate-fade-in rounded-xl border border-l-[3px] border-ink-150 bg-white p-5 shadow-soft sm:p-6',
        CHECK_STATUS_STYLES.unverified.border,
      )}
    >
      <CheckStatusBadge status="unverified" />
      <h4 id={id} className="mt-3 font-sans text-base font-semibold text-ink-900">
        {plural(batch.checks.length, 'contrôle non vérifié', 'contrôles non vérifiés')} pour la même
        raison
      </h4>
      <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-600">{batch.finding.message}</p>
      <p className="mt-3 text-sm font-semibold text-ink-800">Contrôles concernés&nbsp;:</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {batch.checks.map((check) => (
          <li key={check.id}>
            <Badge tone="neutral" title={getCategory(check.category).label}>
              {check.label}
            </Badge>
          </li>
        ))}
      </ul>
      {batch.finding.recommendation ? <Recommendation text={batch.finding.recommendation} /> : null}
    </article>
  );
}
