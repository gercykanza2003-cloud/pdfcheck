import { CircleCheck, X } from 'lucide-react';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { fr } from '@/lib/i18n/fr';
import { formatBytes, formatNumber } from '@/lib/utils/format';
import type { SessionProgress, SessionStatus } from '@/state/analysis-reducer';
import { PdfFileIcon } from './PdfFileIcon';

interface FileCardProps {
  file: File;
  status: SessionStatus;
  progress: SessionProgress | null;
  onRemove: () => void;
  onCancel: () => void;
}

function stageLabel(progress: SessionProgress): string {
  if (progress.stage === 'pages' && progress.page && progress.pageCount) {
    return `Analyse de la page ${formatNumber(progress.page)} sur ${formatNumber(progress.pageCount)}…`;
  }
  return fr.stages[progress.stage];
}

export function FileCard({ file, status, progress, onRemove, onCancel }: FileCardProps) {
  const analyzing = status === 'analyzing';
  const percent = Math.round((progress?.ratio ?? 0) * 100);

  return (
    <div className="animate-scale-in rounded-lg border border-ink-150 bg-white p-4 text-left shadow-soft sm:p-5">
      <div className="flex items-center gap-4">
        <PdfFileIcon />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink-900" title={file.name}>
            {file.name}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-ink-500">
            <span>{formatBytes(file.size)}</span>
            <span aria-hidden="true">·</span>
            {status === 'done' ? (
              <span className="inline-flex items-center gap-1 font-medium text-pass-700">
                <CircleCheck className="size-4" aria-hidden="true" />
                {fr.uploader.done}
              </span>
            ) : analyzing ? (
              <span className="font-medium text-accent-700">{fr.uploader.analyzing}</span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-accent-500" aria-hidden="true" />
                {fr.uploader.ready}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={analyzing ? onCancel : onRemove}
          aria-label={analyzing ? fr.uploader.cancel : fr.uploader.remove}
          title={analyzing ? fr.uploader.cancel : fr.uploader.remove}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-ink-50 hover:text-ink-900"
        >
          <X className="size-4.5" aria-hidden="true" />
        </button>
      </div>

      {analyzing && progress ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-4 text-sm">
            <span className="truncate text-ink-700">{stageLabel(progress)}</span>
            <span className="font-semibold text-ink-900 tabular-nums">{percent}&nbsp;%</span>
          </div>
          <ProgressBar value={progress.ratio} label={`Analyse de ${file.name}`} />
          <p className="sr-only" aria-live="polite">
            {fr.stages[progress.stage]}
          </p>
        </div>
      ) : null}
    </div>
  );
}
