import { describe, expect, it } from 'vitest';
import { makeAnnotations, makeFacts, makePage } from '@/test/factories';
import { securityChecks } from './security';
import { runCheck, severities } from './test-utils';

const run = (id: string, facts = makeFacts()) => runCheck(securityChecks, id, facts);

describe('protection par mot de passe', () => {
  it('distingue les quatre situations', () => {
    expect(run('security.password-protection')[0]?.title).toBe(
      'Aucune protection par mot de passe',
    );
    expect(
      run(
        'security.password-protection',
        makeFacts({ passwordUsed: true, document: { encrypted: true } }),
      )[0]?.title,
    ).toBe('Protégé par un mot de passe d’ouverture');
    expect(
      run('security.password-protection', makeFacts({ document: { encrypted: true } }))[0]?.title,
    ).toBe('Chiffré, sans mot de passe d’ouverture');
    const locked = run(
      'security.password-protection',
      makeFacts({ access: 'password-required' }),
    )[0];
    expect(locked).toMatchObject({
      severity: 'info',
      title: 'Protégé par un mot de passe d’ouverture',
    });
    expect(locked?.message).toContain('son contenu n’a pas été analysé');
  });

  it('ne conclut pas sur le chiffrement si les métadonnées sont illisibles', () => {
    const facts = makeFacts({ document: { unavailable: ['metadata'] } });
    expect(severities(run('security.password-protection', facts))).toEqual(['unverified']);
  });
});

describe('contenus actifs', () => {
  it('signale le JavaScript du document', () => {
    const [finding] = run(
      'security.javascript',
      makeFacts({ document: { javascriptEvents: ['OpenAction'] } }),
    );
    expect(finding?.severity).toBe('warning');
    expect(finding?.details).toContain('Document : OpenAction');
  });

  it('classe les actions de lancement en critique', () => {
    const facts = makeFacts({
      pages: [
        makePage(1, {
          annotations: makeAnnotations({ total: 1, links: { unsafe: ['C:\\Windows\\calc.exe'] } }),
        }),
      ],
    });
    expect(severities(run('security.launch-actions', facts))).toEqual(['critical']);
  });

  it('ne déclare pas l’absence de /Launch sur un document qu’il n’a pas pu lire', () => {
    expect(
      severities(run('security.launch-actions', makeFacts({ access: 'password-required' }))),
    ).toEqual(['unverified']);
    expect(
      severities(
        run(
          'security.launch-actions',
          makeFacts({ access: 'unreadable', raw: { markers: { launch: 1 } } }),
        ),
      ),
    ).toEqual(['critical']);
  });

  it('distingue une facture Factur-X des autres pièces jointes', () => {
    const invoice = makeFacts({
      document: { attachments: [{ filename: 'factur-x.xml', size: 4000 }] },
    });
    expect(severities(run('security.attachments', invoice))).toEqual(['info']);
    const other = makeFacts({
      document: { attachments: [{ filename: 'macro.xlsm', size: 4000 }] },
    });
    expect(severities(run('security.attachments', other))).toEqual(['warning']);
  });

  it('évalue la robustesse du chiffrement, même sans mot de passe', () => {
    const rc4 = makeFacts({
      access: 'password-required',
      raw: { encryption: { version: 2, revision: 3, keyLength: 128 } },
    });
    expect(run('security.encryption-strength', rc4)[0]?.title).toBe(
      'Chiffrement obsolète (RC4 128 bits)',
    );
  });
});
