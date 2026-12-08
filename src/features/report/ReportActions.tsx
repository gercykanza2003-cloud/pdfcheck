'use client';

import { Download, FileJson, FilePlus2, LoaderCircle, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { Report } from '@/lib/analysis/types';
import { downloadBlob, reportFilename, reportToJson } from '@/lib/export/report-export';
import { cn } from '@/lib/utils/cn';

type PdfState = 'idle' | 'generating' | 'error';

interface ReportActionsProps {
  report: Report;
  onNewAnalysis: () => void;
  /** Absent si le fichier n'est plus disponible dans la session. */
  onRestart?: () => void;
  className?: string;
}

export function ReportActions({ report, onNewAnalysis, onRestart, className }: ReportActionsProps) {
  const [pdfState, setPdfState] = useState<PdfState>('idle');
  const generating = pdfState === 'generating';

  const downloadPdf = async () => {
    if (generating) return;
    setPdfState('generating');
    try {
      // pdf-lib et la police ne sont chargés qu'au premier téléchargement.
      const { createPdfReport } = await import('@/lib/export/pdf-report');
      const bytes = await createPdfReport(report);
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), reportFilename(report, 'pdf'));
      setPdfState('idle');
    } catch (error) {
      // Seul le type d'erreur est journalisé : jamais de contenu issu du document.
      console.error(
        `Génération du rapport PDF impossible (${error instanceof Error ? error.name : 'erreur inconnue'}).`,
      );
      setPdfState('error');
    }
  };

  const exportJson = () =>
    downloadBlob(
      new Blob([reportToJson(report)], { type: 'application/json;charset=utf-8' }),
      reportFilename(report, 'json'),
    );

  return (
    <div className={cn('print:hidden', className)}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        <Button onClick={downloadPdf} disabled={generating} aria-busy={generating}>
          {generating ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          {generating ? 'Génération du rapport…' : 'Télécharger mon rapport'}
        </Button>
        <Button variant="secondary" onClick={onNewAnalysis}>
          <FilePlus2 aria-hidden="true" />
          Analyser un autre document
        </Button>
        {onRestart ? (
          <Button variant="secondary" onClick={onRestart}>
            <RefreshCw aria-hidden="true" />
            Relancer l’analyse
          </Button>
        ) : null}
        <Button variant="ghost" onClick={exportJson}>
          <FileJson aria-hidden="true" />
          Exporter en JSON
        </Button>
      </div>
      {pdfState === 'error' ? (
        <p
          role="alert"
          className="text-critical-800 mt-3 rounded-lg bg-critical-50 px-4 py-3 text-sm ring-1 ring-critical-200"
        >
          Le rapport PDF n’a pas pu être généré. Réessayez ; si le problème persiste, exportez les
          résultats au format JSON.
        </p>
      ) : null}
      <p className="mt-3 text-xs text-ink-500">
        Rapport PDF généré dans votre navigateur : date, document, contrôles effectués, résultats et
        limites du diagnostic. Les extraits du contenu ne sont jamais inclus.
      </p>
    </div>
  );
}
