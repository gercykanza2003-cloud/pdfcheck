import { describe, expect, it } from 'vitest';
import { makeFacts } from '@/test/factories';
import { formChecks } from './forms';
import { optimizationChecks } from './optimization';
import { runCheck, severities } from './test-utils';

describe('formulaires', () => {
  it('classe un XFA dynamique en critique', () => {
    const facts = makeFacts({ document: { forms: { xfa: true, pureXfa: true } } });
    expect(severities(runCheck(formChecks, 'forms.xfa', facts))).toEqual(['critical']);
    expect(runCheck(formChecks, 'forms.xfa', makeFacts())).toEqual([]);
  });
});

describe('optimisation', () => {
  it('signale un fichier lourd à titre informatif', () => {
    const facts = makeFacts({ file: { size: 15 * 1024 * 1024 } });
    expect(severities(runCheck(optimizationChecks, 'optimization.file-size', facts))).toEqual([
      'info',
    ]);
  });

  it('ne recommande la linéarisation qu’au-delà d’1 Mo', () => {
    expect(runCheck(optimizationChecks, 'optimization.linearization', makeFacts())).toEqual([]);
    const big = makeFacts({ file: { size: 5 * 1024 * 1024 } });
    expect(severities(runCheck(optimizationChecks, 'optimization.linearization', big))).toEqual([
      'info',
    ]);
  });
});
