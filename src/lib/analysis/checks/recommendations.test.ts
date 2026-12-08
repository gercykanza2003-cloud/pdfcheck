import { describe, expect, it } from 'vitest';
import { makeAnnotations, makeFacts, makeFont, makePage } from '@/test/factories';
import { buildReport } from '../report/build-report';

const noText = { charCount: 0, wordCount: 0, unmappedCharCount: 0, urls: [] };

/** Scénarios qui déclenchent l'ensemble des avertissements et problèmes connus. */
const scenarios = {
  'sans métadonnées ni balisage': makeFacts({
    document: {
      marked: false,
      language: null,
      info: {
        title: null,
        author: null,
        creationDate: null,
        modificationDate: null,
        creationDateRaw: null,
        modificationDateRaw: null,
        fields: [],
      },
      xmp: { present: false, title: null },
    },
    pages: [makePage(1, { structure: null })],
  }),
  'contenus actifs et intégrité': makeFacts({
    raw: {
      headerOffset: 10,
      startxrefValid: false,
      eofMarkerCount: 0,
      markers: { launch: 1, javascript: 2 },
      obfuscatedNameCount: 1,
    },
    document: { javascriptEvents: ['OpenAction'], attachments: [{ filename: 'a.exe', size: 10 }] },
  }),
  'polices, images et liens': makeFacts({
    fonts: [makeFont({ embedded: false, name: 'Arial' })],
    pages: [
      makePage(1, {
        content: {
          fontIds: ['f1'],
          images: [
            {
              pixelWidth: 100,
              pixelHeight: 100,
              displayWidth: 200,
              displayHeight: 200,
              effectivePpi: 36,
            },
          ],
          vectorPaintCount: 0,
        },
        text: { charCount: 500, wordCount: 80, unmappedCharCount: 300, urls: [] },
        annotations: makeAnnotations({
          total: 2,
          links: { unsafe: ['file:///x'], withoutTarget: 1 },
        }),
        structure: { figureCount: 2, figuresWithoutAlt: 2, languages: [] },
      }),
    ],
  }),
  'document numérisé': makeFacts({
    pages: [1, 2].map((n) =>
      makePage(n, {
        text: noText,
        content: {
          fontIds: [],
          images: [
            {
              pixelWidth: 2480,
              pixelHeight: 3508,
              displayWidth: 595,
              displayHeight: 842,
              effectivePpi: 300,
            },
          ],
          vectorPaintCount: 0,
        },
      }),
    ),
  }),
  'chiffrement et formulaires': makeFacts({
    raw: { encryption: { version: 2, revision: 3, keyLength: 40 } },
    document: {
      encrypted: true,
      permissions: {
        print: false,
        printHighQuality: false,
        copy: false,
        copyForAccessibility: false,
        modify: false,
        annotate: false,
        fillForms: false,
        assemble: false,
      },
      forms: { xfa: true, pureXfa: true },
      info: {
        creationDate: '2026-03-01T00:00:00.000Z',
        modificationDate: '2026-01-01T00:00:00.000Z',
      },
    },
  }),
  'pages illisibles': makeFacts({
    pages: [makePage(1), makePage(2, { readable: false, width: 0, height: 0 })],
  }),
  'document protégé': makeFacts({ access: 'password-required' }),
  'document illisible': makeFacts({
    access: 'unreadable',
    openError: { kind: 'invalid-structure', message: 'Invalid PDF structure.' },
  }),
};

describe('qualité des résultats', () => {
  for (const [name, facts] of Object.entries(scenarios)) {
    it(`chaque avertissement, problème ou point non vérifié propose une action (${name})`, () => {
      const report = buildReport(facts);
      const actionable = report.checks
        .flatMap((check) => check.findings)
        .filter((finding) => ['critical', 'warning', 'unverified'].includes(finding.severity));
      expect(actionable.length).toBeGreaterThan(0);
      for (const finding of actionable) {
        expect(finding.recommendation, `${finding.checkId} — ${finding.title}`).toBeTruthy();
      }
    });
  }

  it('n’emploie jamais de formulation de conformité', () => {
    for (const facts of Object.values(scenarios)) {
      const text = JSON.stringify(buildReport(facts).checks);
      expect(text).not.toMatch(
        /conforme (aux|au|à la) (WCAG|RGAA|PDF\/UA)|est accessible|certifié/i,
      );
    }
  });
});
