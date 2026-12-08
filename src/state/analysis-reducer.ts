import type { AnalysisProgress, PasswordReason, Report } from '@/lib/analysis/types';
import type { UploadErrorCode } from '@/lib/i18n/fr';

export type SessionStatus = 'idle' | 'selected' | 'analyzing' | 'done' | 'error';

export interface SessionProgress {
  stage: AnalysisProgress['stage'] | 'loading';
  ratio: number;
  page?: number;
  pageCount?: number;
}

export interface SessionState {
  status: SessionStatus;
  file: File | null;
  progress: SessionProgress | null;
  password: { reason: PasswordReason } | null;
  report: Report | null;
  error: UploadErrorCode | null;
  /** Précision sur l'erreur, par exemple le type réel du fichier refusé. */
  errorDetail: string | null;
}

export type SessionAction =
  | { type: 'select'; file: File }
  | { type: 'reject'; error: UploadErrorCode; detail?: string | null }
  | { type: 'clear' }
  | { type: 'start' }
  | { type: 'progress'; progress: SessionProgress }
  | { type: 'password-requested'; reason: PasswordReason }
  | { type: 'password-answered' }
  | { type: 'complete'; report: Report }
  | { type: 'fail'; error: UploadErrorCode; detail?: string | null }
  | { type: 'cancelled' };

export const initialSessionState: SessionState = {
  status: 'idle',
  file: null,
  progress: null,
  password: null,
  report: null,
  error: null,
  errorDetail: null,
};

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  const analyzing = state.status === 'analyzing';
  switch (action.type) {
    case 'select':
      return analyzing ? state : { ...initialSessionState, status: 'selected', file: action.file };
    case 'reject':
      return analyzing
        ? state
        : {
            ...initialSessionState,
            status: 'error',
            error: action.error,
            errorDetail: action.detail ?? null,
          };
    case 'clear':
      return analyzing ? state : initialSessionState;
    case 'start':
      if (!state.file || analyzing) return state;
      return {
        ...state,
        status: 'analyzing',
        progress: { stage: 'loading', ratio: 0 },
        password: null,
        report: null,
        error: null,
        errorDetail: null,
      };
    case 'progress':
      if (!analyzing) return state;
      // L'avancement ne recule jamais, même si une étape signale un ratio plus faible.
      return {
        ...state,
        progress: {
          ...action.progress,
          ratio: Math.max(state.progress?.ratio ?? 0, action.progress.ratio),
        },
      };
    case 'password-requested':
      return analyzing ? { ...state, password: { reason: action.reason } } : state;
    case 'password-answered':
      return { ...state, password: null };
    case 'complete':
      return analyzing
        ? { ...state, status: 'done', report: action.report, progress: null, password: null }
        : state;
    case 'fail':
      return analyzing
        ? {
            ...state,
            status: 'error',
            error: action.error,
            errorDetail: action.detail ?? null,
            progress: null,
            password: null,
          }
        : state;
    case 'cancelled':
      return analyzing ? { ...state, status: 'selected', progress: null, password: null } : state;
  }
}
