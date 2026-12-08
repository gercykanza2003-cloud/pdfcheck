import { describe, expect, it } from 'vitest';
import { makeFacts, makePage } from '@/test/factories';
import type { Check, CheckResult, FindingDraft } from '../types';
import { buildReport, runCheck } from './build-report';
import { batchUnverified } from './grouping';
import { identifyLimits } from './limits';
import { checkPenalty, checkStatus, gradeFor, resultGroup, scoreFromPenalty } from './scoring';

const finding = (severity: FindingDraft['severity']): FindingDraft => ({
  severity,
  title: 't',
  message: 'm',
});
const check = (
  id: string,
  weight: number,
  findings: FindingDraft[],
  requires: Check['requires'] = [],
): Check => ({
  id,
  category: 'structure',
  label: `Contrôle ${id}`,
  weight,
  requires,
  run: () => findings,
});

describe('exécution des contrôles', () => {
  it('produit « non vérifié » quand une donnée requise manque, sans exécuter le contrôle', () => {
    let executed = false;
    const guarded: Check = {
      ...check('a', 1, []),
      requires: ['metadata'],
      run: () => ((executed = true), []),
    };
    const [result] = runCheck(guarded, makeFacts({ document: { unavailable: ['metadata'] } }));
    expect(executed).toBe(false);
    expect(result).toMatchObject({ severity: 'unverified', title: 'Vérification impossible' });
  });

  it('transforme une erreur interne en « non vérifié »', () => {
    const failing: Check = {
      ...check('b', 1, []),
      run: () => {
        throw new Error('boum');
      },
    };
    expect(runCheck(failing, makeFacts())[0]).toMatchObject({
      severity: 'unverified',
      title: 'Contrôle interrompu',
    });
  });
});

describe('score', () => {
  it('ne compte que le constat le plus grave d’un contrôle', () => {
    expect(checkPenalty(2, [finding('info'), finding('warning')])).toBe(10);
    expect(checkPenalty(3, [finding('critical'), finding('warning')])).toBe(45);
    expect(checkPenalty(1, [finding('unverified')])).toBe(0);
  });

  it('plafonne à 49 avec un point critique et attribue une note', () => {
    expect(scoreFromPenalty(7.5, true)).toBe(49);
    expect(scoreFromPenalty(250, false)).toBe(0);
    expect([95, 80, 65, 45, 10].map(gradeFor)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('détermine le statut de chaque contrôle et sa catégorie d’affichage', () => {
    expect(checkStatus([])).toBe('not-applicable');
    expect(checkStatus([finding('pass'), finding('info')])).toBe('passed');
    expect(checkStatus([finding('info'), finding('unverified')])).toBe('passed');
    expect(checkStatus([finding('unverified')])).toBe('unverified');
    expect(checkStatus([finding('warning'), finding('info')])).toBe('warning');
    expect(checkStatus([finding('critical'), finding('warning')])).toBe('problem');
    expect(resultGroup('problem')).toBe('problems');
    expect(resultGroup('warning')).toBe('warnings');
    expect(resultGroup('passed')).toBe('information');
    expect(resultGroup('unverified')).toBe('information');
    expect(resultGroup('not-applicable')).toBeNull();
  });

  it('explique le score par la somme des pénalités et mesure la couverture', () => {
    const checks = [
      check('a', 2, [finding('warning'), finding('info')]),
      check('b', 1, [finding('pass')]),
      check('c', 3, [finding('warning')]),
      check('d', 1, []),
    ];
    const report = buildReport(makeFacts(), checks);
    expect(report.summary.score).toBe(75);
    expect(report.categories.find((category) => category.id === 'structure')?.penalty).toBe(25);
    expect(report.summary.checks).toEqual({
      passed: 1,
      warning: 2,
      problem: 0,
      unverified: 0,
      'not-applicable': 1,
    });
    expect(report.summary.executed).toBe(3);
    expect(report.summary.penaltyTotal).toBe(25);
    expect(report.checks.find((result) => result.id === 'a')).toMatchObject({
      status: 'warning',
      penalty: 10,
    });
  });

  it('ne calcule pas de score pour un document inaccessible', () => {
    for (const access of ['password-required', 'unreadable'] as const) {
      const report = buildReport(makeFacts({ access }));
      expect(report.summary.score, access).toBeNull();
      expect(report.summary.grade).toBeNull();
      expect(report.summary.checks.unverified).toBeGreaterThan(10);
    }
  });

  it('ne calcule pas de score quand trop de contrôles ne sont pas vérifiés', () => {
    const checks = [
      check('a', 1, [finding('pass')]),
      check('b', 1, [finding('unverified')]),
      check('c', 1, [finding('unverified')]),
    ];
    expect(buildReport(makeFacts(), checks).summary.score).toBeNull();
  });

  it('donne la note A à un document sain', () => {
    const report = buildReport(makeFacts());
    expect(report.schemaVersion).toBe(3);
    expect(report.summary.grade).toBe('A');
    expect(report.summary.checks.problem).toBe(0);
    expect(report.summary.capped).toBe(false);
  });
});

describe('limites de l’analyse', () => {
  it('rappelle toujours les limites de l’outil, dont l’absence d’attestation de conformité', () => {
    const ids = identifyLimits(makeFacts()).map((limit) => limit.id);
    expect(ids).toEqual(expect.arrayContaining(['scope.no-certification', 'scope.no-ocr']));
  });

  it('identifie les parties non analysées et les erreurs', () => {
    const facts = makeFacts({
      raw: { markers: { objectStream: 2 } },
      document: { attachments: [{ filename: 'a.txt', size: 3 }], unavailable: ['outline'] },
      pages: [
        makePage(1),
        makePage(2, { text: null, failures: ['text'] }),
        makePage(3, { readable: false, width: 0, height: 0 }),
        makePage(4, {
          text: null,
          annotations: null,
          structure: null,
          javascriptEvents: null,
          content: null,
          skipped: ['text', 'annotations', 'structure', 'javascript', 'content'],
        }),
      ],
      analysis: { pageLimits: { text: 3, content: 3 } },
    });
    const limits = identifyLimits(facts);
    const byId = Object.fromEntries(limits.map((limit) => [limit.id, limit]));
    expect(byId['coverage.text-limit']?.pages).toEqual([4]);
    expect(byId['coverage.content-limit']?.pages).toEqual([4]);
    expect(byId['coverage.object-streams']).toBeDefined();
    expect(byId['coverage.attachments']).toBeDefined();
    expect(byId['error.document.outline']?.description).toContain('les signets');
    expect(byId['error.pages']?.pages).toEqual([3]);
    expect(byId['error.page.text']?.pages).toEqual([2]);
  });

  it('explique pourquoi un document protégé n’est pas analysé', () => {
    const ids = identifyLimits(makeFacts({ access: 'password-required' })).map((limit) => limit.id);
    expect(ids).toContain('coverage.locked');
  });

  it('identifie une analyse interrompue', () => {
    const facts = makeFacts({
      pages: [makePage(1), makePage(2, { readable: null })],
      analysis: { interruptedAtPage: 2 },
    });
    expect(
      identifyLimits(facts).find((limit) => limit.id === 'coverage.interrupted')?.pages,
    ).toEqual([2]);
  });
});

describe('regroupement des contrôles non vérifiés', () => {
  const result = (
    id: string,
    message: string,
    status: CheckResult['status'] = 'unverified',
  ): CheckResult => ({
    id,
    label: id,
    category: 'structure',
    weight: 1,
    status,
    penalty: 0,
    findings: [
      {
        checkId: id,
        category: 'structure',
        severity: status === 'unverified' ? 'unverified' : 'pass',
        title: 'Vérification impossible',
        message,
        recommendation: 'Relancez l’analyse.',
      },
    ],
  });

  it('regroupe les contrôles non vérifiés pour une même raison, à partir de trois', () => {
    const checks = [
      result('a', 'Document protégé.'),
      result('b', 'Document protégé.'),
      result('c', 'Raison spécifique.'),
      result('d', 'Document protégé.'),
      result('e', 'Document protégé.', 'passed'),
    ];
    const { batches, others } = batchUnverified(checks);
    expect(batches).toHaveLength(1);
    expect(batches[0]?.checks.map((check) => check.id)).toEqual(['a', 'b', 'd']);
    expect(others.map((check) => check.id)).toEqual(['c', 'e']);
  });

  it('ne regroupe pas deux contrôles seulement', () => {
    const { batches, others } = batchUnverified([result('a', 'X.'), result('b', 'X.')]);
    expect(batches).toHaveLength(0);
    expect(others).toHaveLength(2);
  });
});
