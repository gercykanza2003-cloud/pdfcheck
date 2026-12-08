'use client';

import { ArrowRight, FileUp, LoaderCircle, Lock, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';
import { useAnalysisSession } from '@/state/AnalysisSession';
import { FileCard } from './FileCard';
import { PasswordForm } from './PasswordForm';
import { UploadError } from './UploadError';

function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

/** Zone d'analyse complète : dépôt, sélection, progression, mot de passe et erreurs. */
export function Uploader({ className }: { className?: string }) {
  const { state, selectFiles, clear, start, cancel, submitPassword, skipPassword } =
    useAnalysisSession();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const autoStartRef = useRef(false);
  const dragDepthRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  const analyzing = state.status === 'analyzing';
  const file = state.file;

  // Un fichier lâché hors de la zone n'est jamais ouvert par le navigateur : script en tête de page
  // (src/app/layout.tsx), actif avant même l'hydratation.

  const handleFiles = async (files: FileList | File[]) => {
    const autoStart = autoStartRef.current;
    autoStartRef.current = false;
    const accepted = await selectFiles(files);
    if (accepted && autoStart) void start(accepted);
  };

  const openPicker = (autoStart: boolean) => {
    if (analyzing) return;
    autoStartRef.current = autoStart;
    inputRef.current?.click();
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { files } = event.target;
    if (files && files.length > 0) void handleFiles(files);
    else autoStartRef.current = false;
    // Permet de resélectionner le même fichier.
    event.target.value = '';
  };

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragging(true);
  };
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = analyzing ? 'none' : 'copy';
  };
  const onDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    if (!analyzing && event.dataTransfer.files.length > 0) {
      autoStartRef.current = false;
      void handleFiles(event.dataTransfer.files);
    }
  };

  const primaryLabel = analyzing
    ? fr.uploader.analyzing
    : state.status === 'done'
      ? fr.uploader.viewReport
      : fr.uploader.analyze;

  const onPrimaryClick = () => {
    if (analyzing) return;
    if (state.status === 'done') router.push('/rapport');
    else if (file) void start();
    else openPicker(true);
  };

  const active = dragging && !analyzing;

  return (
    <div className={cn('mx-auto w-full max-w-3xl', className)}>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={onInputChange}
        aria-label={fr.uploader.inputLabel}
        className="hidden"
      />

      <div
        data-testid="zone-depot"
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cn(
          'rounded-[1.25rem] bg-white p-2 ring-1 transition-[box-shadow,transform] duration-300',
          active ? 'scale-[1.01] shadow-glow ring-accent-300' : 'shadow-lift ring-ink-150',
        )}
      >
        {file ? (
          <div
            className={cn(
              'rounded-xl p-2 transition-colors sm:p-3',
              active ? 'bg-accent-50/70 bg-dropzone-active' : 'bg-ink-25',
            )}
          >
            <FileCard
              file={file}
              status={state.status}
              progress={state.progress}
              onRemove={clear}
              onCancel={cancel}
            />
            {state.password ? (
              <PasswordForm
                key={state.password.reason}
                reason={state.password.reason}
                onSubmit={submitPassword}
                onSkip={skipPassword}
              />
            ) : null}
            {!analyzing && state.status !== 'done' ? (
              <p className="mt-3 hidden text-center text-xs text-ink-500 pointer-fine:block">
                {active ? fr.uploader.dropActive : fr.uploader.replaceHint}
              </p>
            ) : null}
          </div>
        ) : (
          <div
            onClick={() => openPicker(false)}
            className={cn(
              'group flex cursor-pointer flex-col items-center rounded-xl px-6 py-10 text-center transition-colors duration-200 sm:py-12',
              active ? 'bg-accent-50/70 bg-dropzone-active' : 'bg-dropzone hover:bg-ink-25',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-16 items-center justify-center rounded-2xl bg-accent-50 text-accent-600 ring-1 ring-accent-100 transition-transform duration-300',
                active ? '-translate-y-1 scale-105' : 'group-hover:-translate-y-0.5',
              )}
            >
              <FileUp className="size-7" strokeWidth={1.7} />
            </span>
            <p className="mt-5 font-display text-lg font-semibold text-ink-900 sm:text-xl">
              {active ? (
                fr.uploader.dropActive
              ) : (
                <>
                  <span className="pointer-coarse:hidden">{fr.uploader.dropTitle}</span>
                  <span className="hidden pointer-coarse:inline">{fr.uploader.dropTitleTouch}</span>
                </>
              )}
            </p>
            <p className="mt-1.5 text-sm text-ink-500 pointer-coarse:hidden">{fr.uploader.or}</p>
            <Button
              variant="secondary"
              className="mt-3"
              onClick={(event) => {
                event.stopPropagation();
                openPicker(false);
              }}
            >
              {fr.uploader.browse}
            </Button>
            <p className="mt-6 text-center text-xs text-ink-500">
              <Lock
                className="mr-1.5 inline size-3.5 -translate-y-px align-middle"
                aria-hidden="true"
              />
              {fr.uploader.limits}
            </p>
          </div>
        )}
      </div>

      {state.status === 'error' && state.error ? (
        <div className="mt-4">
          <UploadError
            code={state.error}
            detail={state.errorDetail}
            onDismiss={file ? undefined : clear}
          />
        </div>
      ) : null}

      <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
        <Button
          size="lg"
          onClick={onPrimaryClick}
          disabled={analyzing}
          aria-busy={analyzing}
          className="sm:min-w-60"
        >
          {analyzing ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
          {primaryLabel}
          {!analyzing ? <ArrowRight aria-hidden="true" /> : null}
        </Button>
        {state.status === 'done' ? (
          <Button size="lg" variant="secondary" onClick={clear}>
            <RotateCcw aria-hidden="true" />
            {fr.uploader.newAnalysis}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
