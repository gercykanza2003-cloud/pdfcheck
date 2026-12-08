import { describe, expect, it } from 'vitest';
import { buildReport } from '@/lib/analysis/report/build-report';
import { makeFacts } from '@/test/factories';
import {
  initialSessionState,
  sessionReducer,
  type SessionAction,
  type SessionState,
} from './analysis-reducer';

const file = new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' });
const run = (...actions: SessionAction[]): SessionState =>
  actions.reduce(sessionReducer, initialSessionState);

describe('sessionReducer', () => {
  it('suit le parcours nominal sélection → analyse → rapport', () => {
    const report = buildReport(makeFacts());
    const state = run(
      { type: 'select', file },
      { type: 'start' },
      { type: 'progress', progress: { stage: 'pages', ratio: 0.5 } },
      { type: 'complete', report },
    );
    expect(state).toMatchObject({ status: 'done', report, file });
  });

  it('ne démarre pas sans fichier et garde une progression monotone', () => {
    expect(run({ type: 'start' }).status).toBe('idle');
    const state = run(
      { type: 'select', file },
      { type: 'start' },
      { type: 'progress', progress: { stage: 'pages', ratio: 0.6 } },
      { type: 'progress', progress: { stage: 'pages', ratio: 0.4 } },
    );
    expect(state.progress?.ratio).toBe(0.6);
  });

  it('ignore une nouvelle sélection pendant l’analyse et revient à « sélectionné » après annulation', () => {
    const other = new File(['%PDF-1.7'], 'b.pdf');
    expect(
      run({ type: 'select', file }, { type: 'start' }, { type: 'select', file: other }).file,
    ).toBe(file);
    expect(run({ type: 'select', file }, { type: 'start' }, { type: 'cancelled' }).status).toBe(
      'selected',
    );
  });

  it('conserve le type réel détecté lors d’un refus', () => {
    expect(run({ type: 'reject', error: 'not-pdf', detail: 'une image PNG' })).toMatchObject({
      status: 'error',
      file: null,
      error: 'not-pdf',
      errorDetail: 'une image PNG',
    });
  });

  it('conserve le fichier en cas d’échec de l’analyse', () => {
    const state = run(
      { type: 'select', file },
      { type: 'start' },
      { type: 'fail', error: 'engine-failed' },
    );
    expect(state).toMatchObject({ status: 'error', error: 'engine-failed', file });
  });
});
