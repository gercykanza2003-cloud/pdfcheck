'use client';

import { FileText, ShieldCheck } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import type { Report } from '@/lib/analysis/types';
import { formatBytes, formatDateTime, formatNumber } from '@/lib/utils/format';
import { DocumentDetails } from './DocumentDetails';
import { LimitsSection } from './LimitsSection';
import { ReportActions } from './ReportActions';
import { ResultsSection } from './ResultsSection';
import { ScoreGrid } from './ScoreGrid';
import { SummaryPanel } from './SummaryPanel';

interface ReportViewProps {
  report: Report;
  onNewAnalysis: () => void;
  onRestart?: () => void;
}

export function ReportView({ report, onNewAnalysis, onRestart }: ReportViewProps) {
  const { facts } = report;
  const version = facts.document?.pdfVersion ?? facts.raw.headerVersion;
  const keyFacts: ReadonlyArray<{ label: string; value: string }> = [
    { label: 'Taille', value: formatBytes(report.file.size) },
    {
      label: 'Pages',
      value: facts.document ? formatNumber(facts.document.pageCount) : 'Non vérifié',
    },
    ...(version ? [{ label: 'Version PDF', value: version }] : []),
    { label: 'Analysé le', value: formatDateTime(report.generatedAt) ?? '—' },
  ];

  return (
    <div className="pb-20">
      <div className="border-b border-ink-150 bg-hero">
        <Container className="py-10 sm:py-12">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-accent-700">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Rapport de diagnostic · généré localement
          </p>
          <h1 className="mt-3 flex items-start gap-3 text-2xl leading-tight font-bold break-words sm:text-3xl">
            <FileText className="mt-1 size-7 shrink-0 text-ink-400" aria-hidden="true" />
            <span className="min-w-0">{report.file.name}</span>
          </h1>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {keyFacts.map((fact) => (
              <div key={fact.label} className="flex items-baseline gap-1.5">
                <dt className="text-ink-500">{fact.label}</dt>
                <dd className="font-semibold text-ink-900 tabular-nums">{fact.value}</dd>
              </div>
            ))}
          </dl>
          <ReportActions
            className="mt-7"
            report={report}
            onNewAnalysis={onNewAnalysis}
            onRestart={onRestart}
          />
        </Container>
      </div>

      <Container className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-10">
          <SummaryPanel report={report} />
          <ResultsSection report={report} />
          {report.summary.score !== null ? <ScoreGrid report={report} /> : null}
          <LimitsSection limits={report.limits} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <DocumentDetails facts={facts} />
          <p className="flex gap-3 rounded-xl border border-ink-150 bg-ink-25 p-4 text-xs leading-relaxed text-ink-600">
            <ShieldCheck className="size-4 shrink-0 text-accent-600" aria-hidden="true" />
            Ce rapport a été produit dans votre navigateur et n’est enregistré nulle part : il
            disparaît à la fermeture ou au rechargement de l’onglet. Téléchargez-le pour le
            conserver.
          </p>
        </aside>
      </Container>
    </div>
  );
}
