import { describe, expect, it } from 'vitest';
import { makeFacts, makePage } from '@/test/factories';
import { structureChecks } from './structure';
import { runCheck, severities } from './test-utils';

const run = (id: string, facts = makeFacts()) => runCheck(structureChecks, id, facts);

describe('format PDF', () => {
  it('vérifie la signature réelle et signale une extension inhabituelle', () => {
    expect(severities(run('structure.format'))).toEqual(['pass']);
    const renamed = run('structure.format', makeFacts({ file: { extension: 'txt' } }));
    // Constats triés par gravité : l’information précède le point réussi.
    expect(severities(renamed)).toEqual(['info', 'pass']);
    expect(renamed[0]?.message).toContain('.txt');
  });

  it('signale des données avant l’en-tête', () => {
    expect(severities(run('structure.format', makeFacts({ raw: { headerOffset: 12 } })))).toEqual([
      'warning',
    ]);
  });
});

describe('lisibilité', () => {
  it('confirme un document lisible', () => {
    expect(run('structure.readability')[0]).toMatchObject({
      severity: 'pass',
      title: 'Document lisible',
    });
  });

  it('distingue un document illisible d’un document numérisé', () => {
    const [finding] = run(
      'structure.readability',
      makeFacts({
        access: 'unreadable',
        openError: { kind: 'invalid-structure', message: 'Invalid PDF structure.' },
      }),
    );
    expect(finding?.severity).toBe('critical');
    expect(finding?.message).toContain('Invalid PDF structure.');
    expect(finding?.message).toContain('Il ne s’agit pas d’un document numérisé');
  });

  it('ne conclut pas sur un document protégé non déverrouillé', () => {
    expect(
      severities(run('structure.readability', makeFacts({ access: 'password-required' }))),
    ).toEqual(['unverified']);
  });

  it('signale les pages illisibles et les pages non vérifiées', () => {
    const facts = makeFacts({
      pages: [makePage(1), makePage(2, { readable: false }), makePage(3, { readable: null })],
    });
    expect(severities(run('structure.readability', facts))).toEqual(['critical', 'unverified']);
  });
});

describe('intégrité', () => {
  it('ne traite un fichier sans %%EOF en critique que s’il n’est pas lisible', () => {
    expect(
      severities(run('structure.end-of-file', makeFacts({ raw: { eofMarkerCount: 0 } }))),
    ).toEqual(['warning']);
    expect(
      severities(
        run(
          'structure.end-of-file',
          makeFacts({ access: 'unreadable', raw: { eofMarkerCount: 0 } }),
        ),
      ),
    ).toEqual(['critical']);
  });

  it('compte les révisions incrémentales hors linéarisation', () => {
    expect(
      severities(
        run(
          'structure.incremental-updates',
          makeFacts({ raw: { eofMarkerCount: 2, linearizationDictionary: true } }),
        ),
      ),
    ).toEqual(['pass']);
    expect(
      run('structure.incremental-updates', makeFacts({ raw: { eofMarkerCount: 3 } }))[0]?.title,
    ).toContain('2');
  });
});
