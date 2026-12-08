import { CircleAlert, X } from 'lucide-react';
import { fr, type UploadErrorCode } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';

const SOFT_ERRORS: ReadonlySet<UploadErrorCode> = new Set(['aborted']);

export function UploadError({
  code,
  detail,
  onDismiss,
}: {
  code: UploadErrorCode;
  /** Type réel détecté (« une image PNG »), affiché pour un fichier refusé. */
  detail?: string | null;
  onDismiss?: () => void;
}) {
  const { title, description } = fr.errors[code];
  const soft = SOFT_ERRORS.has(code);
  return (
    <div
      role="alert"
      className={cn(
        'flex animate-scale-in items-start gap-3 rounded-xl border p-4 text-left',
        soft ? 'border-warning-200 bg-warning-50/70' : 'border-critical-200 bg-critical-50/70',
      )}
    >
      <CircleAlert
        aria-hidden="true"
        className={cn('mt-0.5 size-5 shrink-0', soft ? 'text-warning-500' : 'text-critical-500')}
      />
      <div className="min-w-0 flex-1">
        <p className={cn('font-semibold', soft ? 'text-warning-700' : 'text-critical-700')}>
          {title}
        </p>
        {code === 'not-pdf' && detail ? (
          <p className="mt-0.5 text-sm leading-relaxed text-ink-700">
            Son contenu correspond à <strong className="font-semibold">{detail}</strong>, même si
            son nom se termine par .pdf. Exportez votre document au format PDF, puis réessayez.
          </p>
        ) : (
          <p className="mt-0.5 text-sm leading-relaxed text-ink-700">{description}</p>
        )}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fermer le message"
          className="-m-1 rounded-md p-1 text-ink-500 transition-colors hover:bg-white/70 hover:text-ink-900"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
