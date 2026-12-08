'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import type * as EngineModule from '@/lib/analysis';
import { isAnalysisError } from '@/lib/analysis/errors';
import { validatePdfFile } from '@/lib/analysis/input/validate-file';
import type { AnalysisProgress, PasswordReason } from '@/lib/analysis/types';
import { initialSessionState, sessionReducer, type SessionState } from './analysis-reducer';

type Engine = typeof EngineModule;

let enginePromise: Promise<Engine> | null = null;

/** Charge le moteur (et pdf.js) à la demande, une seule fois. */
export function loadEngine(): Promise<Engine> {
  enginePromise ??= import('@/lib/analysis').catch((error: unknown) => {
    enginePromise = null;
    throw error;
  });
  return enginePromise;
}

interface AnalysisSession {
  state: SessionState;
  /** Valide puis retient le fichier ; renvoie le fichier accepté, ou null. */
  selectFiles: (files: FileList | readonly File[]) => Promise<File | null>;
  clear: () => void;
  start: (file?: File) => Promise<void>;
  cancel: () => void;
  submitPassword: (password: string) => void;
  /** Poursuit sans mot de passe : rapport limité à ce qui est vérifiable sans ouvrir le contenu. */
  skipPassword: () => void;
}

const SessionContext = createContext<AnalysisSession | null>(null);

const PROGRESS_STEP = 0.005;

export function AnalysisSessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(sessionReducer, initialSessionState);
  const router = useRouter();
  const stateRef = useRef(state);
  const controllerRef = useRef<AbortController | null>(null);
  const passwordResolverRef = useRef<((password: string | null) => void) | null>(null);
  const lastProgressRef = useRef<{ stage: string; ratio: number } | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const answerPassword = useCallback((password: string | null) => {
    const resolve = passwordResolverRef.current;
    passwordResolverRef.current = null;
    dispatch({ type: 'password-answered' });
    resolve?.(password);
  }, []);

  const selectFiles = useCallback(async (files: FileList | readonly File[]) => {
    if (stateRef.current.status === 'analyzing') return null;
    const list = Array.from(files);
    if (list.length === 0) return null;
    if (list.length > 1) {
      dispatch({ type: 'reject', error: 'multiple-files' });
      return null;
    }
    const file = list[0] as File;
    try {
      await validatePdfFile(file);
    } catch (error) {
      dispatch({
        type: 'reject',
        error: isAnalysisError(error) ? error.code : 'read-failed',
        detail: isAnalysisError(error) ? error.detail : null,
      });
      return null;
    }
    dispatch({ type: 'select', file });
    // Préchargement du moteur pendant que l'utilisateur relit son choix.
    void loadEngine().catch(() => undefined);
    return file;
  }, []);

  const clear = useCallback(() => dispatch({ type: 'clear' }), []);

  const start = useCallback(
    async (selected?: File) => {
      const file = selected ?? stateRef.current.file;
      if (!file || stateRef.current.status === 'analyzing') return;
      if (selected) dispatch({ type: 'select', file: selected });
      const controller = new AbortController();
      controllerRef.current = controller;
      lastProgressRef.current = null;
      dispatch({ type: 'start' });

      const onProgress = (progress: AnalysisProgress) => {
        const last = lastProgressRef.current;
        if (
          last &&
          last.stage === progress.stage &&
          progress.ratio - last.ratio < PROGRESS_STEP &&
          progress.ratio < 1
        ) {
          return;
        }
        lastProgressRef.current = { stage: progress.stage, ratio: progress.ratio };
        dispatch({ type: 'progress', progress });
      };
      const requestPassword = (reason: PasswordReason) =>
        new Promise<string | null>((resolve) => {
          passwordResolverRef.current = resolve;
          dispatch({ type: 'password-requested', reason });
        });

      try {
        const engine = await loadEngine();
        const report = await engine.analyzePdf(file, {
          signal: controller.signal,
          onProgress,
          requestPassword,
        });
        if (controller.signal.aborted) return;
        dispatch({ type: 'complete', report });
        router.push('/rapport');
      } catch (error) {
        if (controller.signal.aborted) {
          dispatch({ type: 'cancelled' });
          return;
        }
        if (!isAnalysisError(error) || error.code === 'unknown') {
          // Seul le type d'erreur est journalisé : un message pourrait reprendre des données du document.
          console.error(
            `Analyse interrompue par une erreur inattendue (${error instanceof Error ? error.name : typeof error}).`,
          );
        }
        dispatch({
          type: 'fail',
          error: isAnalysisError(error) ? error.code : 'unknown',
          detail: isAnalysisError(error) ? error.detail : null,
        });
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    },
    [router],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    if (passwordResolverRef.current) answerPassword(null);
  }, [answerPassword]);

  const value = useMemo<AnalysisSession>(
    () => ({
      state,
      selectFiles,
      clear,
      start,
      cancel,
      submitPassword: (password: string) => answerPassword(password),
      skipPassword: () => answerPassword(null),
    }),
    [state, selectFiles, clear, start, cancel, answerPassword],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useAnalysisSession(): AnalysisSession {
  const session = useContext(SessionContext);
  if (!session)
    throw new Error('useAnalysisSession doit être utilisé dans <AnalysisSessionProvider>.');
  return session;
}
