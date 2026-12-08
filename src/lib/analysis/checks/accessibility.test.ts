import { describe, expect, it } from 'vitest';
import { makeFacts, makePage } from '@/test/factories';
import { accessibilityChecks, describeLanguage } from './accessibility';
import { plain, runCheck, severities } from './test-utils';

const run = (id: string, facts = makeFacts()) => runCheck(accessibilityChecks, id, facts);

describe('langue', () => {
  it('reconnaît la langue déclarée au niveau du document', () => {
    expect(run('accessibility.language')[0]).toMatchObject({
      severity: 'pass',
      message: 'français (France) (fr-FR), déclarée au niveau du document (/Lang).',
    });
  });

  it('cherche d’autres déclarations quand /Lang manque', () => {
    const facts = makeFacts({
      document: { language: null, xmp: { languages: ['fr'] } },
      pages: [
        makePage(1, { structure: { figureCount: 0, figuresWithoutAlt: 0, languages: ['en'] } }),
      ],
    });
    const [finding] = run('accessibility.language', facts);
    expect(finding?.title).toBe('Langue non déclarée au niveau du document');
    expect(finding?.message).toContain('métadonnées XMP : fr');
    expect(finding?.message).toContain('éléments de structure : en');
  });

  it('signale l’absence totale et les étiquettes invalides', () => {
    expect(
      run('accessibility.language', makeFacts({ document: { language: null } }))[0]?.title,
    ).toBe('Aucune déclaration de langue');
    expect(
      run('accessibility.language', makeFacts({ document: { language: 'français!' } }))[0]?.title,
    ).toBe('Déclaration de langue invalide');
    expect(describeLanguage('en-GB').valid).toBe(true);
  });

  it('n’est pas vérifiée si le document n’est pas accessible', () => {
    expect(
      severities(run('accessibility.language', makeFacts({ access: 'password-required' }))),
    ).toEqual(['unverified']);
  });
});

describe('balisage et textes alternatifs', () => {
  it('ne prétend jamais à une conformité', () => {
    const [finding] = run('accessibility.tagged');
    expect(finding?.severity).toBe('pass');
    expect(finding?.message).toContain('n’est pas évaluée');
  });

  it('signale un document non balisé', () => {
    const facts = makeFacts({
      document: { marked: false },
      pages: [makePage(1, { structure: null })],
    });
    expect(severities(run('accessibility.tagged', facts))).toEqual(['warning']);
  });

  it('ne conclut pas sans information de balisage lisible', () => {
    const facts = makeFacts({
      document: { marked: false, unavailable: ['markInfo'] },
      pages: [makePage(1, { structure: null, failures: ['structure'] })],
    });
    expect(severities(run('accessibility.tagged', facts))).toEqual(['unverified']);
  });

  it('signale les illustrations sans texte alternatif', () => {
    const facts = makeFacts({
      pages: [makePage(1, { structure: { figureCount: 3, figuresWithoutAlt: 2, languages: [] } })],
    });
    expect(plain(run('accessibility.alt-text', facts)[0]?.title)).toBe(
      '2 illustrations sans texte alternatif',
    );
  });
});
