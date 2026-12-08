/**
 * Tests d'intégration : de vrais PDF (générés par pdf-lib ou chiffrés par pypdf) passent par PDF.js,
 * exactement comme dans le navigateur. Après chaque test, aucun document PDF.js ne doit rester ouvert.
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildCorruptedPdfs,
  buildLinksPdf,
  buildMixedPdf,
  buildNoMetadataPdf,
  buildRichPdf,
  buildScannedPdf,
  buildTextPdf,
  buildXmpOnlyPdf,
  makePng,
} from '@/test/pdf-fixtures';
import { MAX_FILE_SIZE } from './constants';
import { AnalysisError } from './errors';
import { analyzeBytes, analyzePdf, openDocumentCount, type AnalyzeBytesOptions } from './index';
import type { PdfjsAssets } from './pdfjs/load-document';
import type { Finding, Report } from './types';

const pdfjsRoot = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const NODE_ASSETS: PdfjsAssets = {
  cMapUrl: `${path.join(pdfjsRoot, 'cmaps')}/`,
  iccUrl: `${path.join(pdfjsRoot, 'iccs')}/`,
  wasmUrl: `${path.join(pdfjsRoot, 'wasm')}/`,
};
const fixture = (name: string) =>
  readFile(path.join(import.meta.dirname, '../../../e2e/fixtures', name));

function analyze(bytes: Uint8Array, options: Partial<AnalyzeBytesOptions> = {}): Promise<Report> {
  return analyzeBytes(bytes, { fileName: 'document.pdf', assets: NODE_ASSETS, ...options });
}

function findings(report: Report, checkId: string): Finding[] {
  return report.categories
    .flatMap((category) => category.findings)
    .filter((finding) => finding.checkId === checkId);
}

function first(report: Report, checkId: string): Finding {
  const [finding] = findings(report, checkId);
  if (!finding) throw new Error(`Aucun résultat pour ${checkId}`);
  return finding;
}

const plain = (text: string) => text.replace(/[  ]/g, ' ');

async function rejection(promise: Promise<unknown>): Promise<AnalysisError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AnalysisError) return error;
    throw error;
  }
  throw new Error('Une AnalysisError était attendue');
}

afterEach(() => {
  // Libération des ressources : chaque document ouvert par PDF.js doit avoir été détruit.
  expect(openDocumentCount()).toBe(0);
});

describe('document texte avec métadonnées', () => {
  it('vérifie les douze contrôles demandés', async () => {
    const report = await analyze(await buildTextPdf(2));
    expect(report.access).toBe('opened');

    expect(first(report, 'structure.format')).toMatchObject({
      severity: 'pass',
      title: 'Format PDF vérifié',
    });
    expect(first(report, 'structure.readability')).toMatchObject({
      severity: 'pass',
      title: 'Document lisible',
    });
    expect(plain(first(report, 'pages.count').title)).toBe('2 pages');
    expect(first(report, 'content.text-extraction').severity).toBe('pass');
    expect(first(report, 'content.pages-without-text').severity).toBe('pass');
    expect(first(report, 'metadata.presence').severity).toBe('pass');
    expect(first(report, 'metadata.title').message).toBe(
      '« Rapport annuel 2026 » (dictionnaire d’informations).',
    );
    expect(first(report, 'metadata.author').message).toContain('Service qualité');
    expect(first(report, 'accessibility.language').message).toContain('fr-FR');
    expect(first(report, 'content.links').title).toBe('Aucun lien cliquable');
    expect(first(report, 'security.password-protection').title).toBe(
      'Aucune protection par mot de passe',
    );
    expect(report.limits.map((limit) => limit.id)).toContain('scope.no-certification');

    expect(report.summary.score).not.toBeNull();
    expect(report.facts.textSample?.excerpt).toContain('contenu de démonstration');
  });

  it('accepte un PDF portant une autre extension, en le signalant', async () => {
    const report = await analyze(await buildTextPdf(1), { fileName: 'export.txt' });
    // Les constats sont triés par gravité : l'information précède le point conforme.
    expect(findings(report, 'structure.format').map((finding) => finding.severity)).toEqual([
      'info',
      'pass',
    ]);
  });
});

describe('métadonnées', () => {
  it('signale l’absence de métadonnées sans inventer de valeur', async () => {
    const report = await analyze(await buildNoMetadataPdf());
    expect(first(report, 'metadata.presence')).toMatchObject({
      severity: 'warning',
      title: 'Aucune métadonnée',
    });
    expect(first(report, 'metadata.title').severity).toBe('warning');
    expect(first(report, 'metadata.author')).toMatchObject({
      severity: 'info',
      title: 'Aucun auteur déclaré',
    });
    expect(first(report, 'accessibility.language').title).toBe('Aucune déclaration de langue');
  });

  it('lit titre, auteur et langue dans les métadonnées XMP', async () => {
    const report = await analyze(await buildXmpOnlyPdf());
    expect(first(report, 'metadata.title').message).toBe('« Titre XMP » (métadonnées XMP).');
    expect(first(report, 'metadata.author').message).toContain(
      '« Alice Martin » (métadonnées XMP)',
    );
    const language = first(report, 'accessibility.language');
    expect(language.title).toBe('Langue non déclarée au niveau du document');
    expect(language.message).toContain('métadonnées XMP : fr-FR');
  });
});

describe('pages sans texte', () => {
  it('ne confond pas un PDF numérisé avec un PDF invalide', async () => {
    const report = await analyze(await buildScannedPdf(2));
    expect(report.access).toBe('opened');
    expect(first(report, 'structure.readability').severity).toBe('pass');
    expect(first(report, 'content.text-extraction').title).toBe('Aucun texte extrait');
    const textless = first(report, 'content.pages-without-text');
    expect(textless.severity).toBe('warning');
    expect(textless.title).toBe('Aucun texte extractible : document probablement numérisé');
    expect(plain(textless.details?.[0] ?? '')).toBe(
      'Image pleine page, probablement numérisée : pages 1, 2',
    );
  });

  it('caractérise chaque page sans texte sans en faire une anomalie', async () => {
    const report = await analyze(await buildMixedPdf());
    const textless = first(report, 'content.pages-without-text');
    expect(textless.severity).toBe('info');
    expect(textless.pages).toEqual([2, 3, 4]);
    expect(textless.details?.map(plain)).toEqual([
      'Image pleine page, probablement numérisée : page 4',
      'Contenu graphique sans texte (dessin, illustration) : page 3',
      'Page vide : page 2',
    ]);
  });
});

describe('liens', () => {
  it('détecte et classe les liens, y compris les adresses non cliquables', async () => {
    const report = await analyze(await buildLinksPdf());
    const links = findings(report, 'content.links');
    expect(links.map((finding) => finding.title).map(plain)).toEqual([
      'Liens vers des cibles non standard',
      '1 lien sans destination',
      '5 liens détectés',
      '1 adresse web non cliquable',
    ]);
    expect(plain(links[2]?.message ?? '')).toContain(
      '1 lien web vers 1 domaine, 1 lien interne, 1 adresse e-mail, 2 cibles non standard',
    );
    expect(links[0]?.details).toEqual(['file:///etc/hosts']);
    expect(links[3]?.details).toEqual(['www.exemple-sans-lien.fr']);
    expect(first(report, 'security.launch-actions')).toMatchObject({
      severity: 'critical',
      details: ['calc.exe'],
    });
  });
});

describe('protection par mot de passe', () => {
  it('produit un rapport partiel, sans score, si le mot de passe n’est pas fourni', async () => {
    const report = await analyze(await fixture('protege-aes256.pdf'));
    expect(report.access).toBe('password-required');
    expect(report.summary.score).toBeNull();
    expect(first(report, 'security.password-protection').title).toBe(
      'Protégé par un mot de passe d’ouverture',
    );
    expect(first(report, 'structure.format').severity).toBe('pass');
    expect(first(report, 'content.text-extraction').severity).toBe('unverified');
    expect(first(report, 'pages.count').severity).toBe('unverified');
    expect(report.limits.map((limit) => limit.id)).toContain('coverage.locked');
  });

  it('redemande le mot de passe s’il est incorrect, puis analyse le document', async () => {
    const answers = ['mauvais', 'pdfcheck'];
    const reasons: string[] = [];
    const report = await analyze(await fixture('protege-aes256.pdf'), {
      requestPassword: async (reason) => {
        reasons.push(reason);
        return answers.shift() ?? null;
      },
    });
    expect(reasons).toEqual(['required', 'incorrect']);
    expect(report.access).toBe('opened');
    expect(report.facts.passwordUsed).toBe(true);
    expect(first(report, 'content.text-extraction').severity).toBe('pass');
    expect(first(report, 'security.encryption-strength').title).toBe('Chiffrement AES 256 bits');
  });

  it('permet de continuer sans mot de passe', async () => {
    const report = await analyze(await fixture('protege-aes256.pdf'), {
      requestPassword: async () => null,
    });
    expect(report.access).toBe('password-required');
  });

  it('analyse un document chiffré sans mot de passe d’ouverture et signale le RC4', async () => {
    const report = await analyze(await fixture('restreint-rc4.pdf'));
    expect(report.access).toBe('opened');
    expect(first(report, 'security.password-protection').title).toBe(
      'Chiffré, sans mot de passe d’ouverture',
    );
    expect(first(report, 'security.encryption-strength').title).toBe(
      'Chiffrement obsolète (RC4 128 bits)',
    );
    expect(first(report, 'security.permissions').title).toBe(
      'Lecture par les technologies d’assistance interdite',
    );
  });
});

describe('fichiers corrompus et erreurs PDF.js', () => {
  it('rend compte d’un PDF illisible sans le confondre avec un document numérisé', async () => {
    const { headerOnly } = await buildCorruptedPdfs();
    const report = await analyze(headerOnly);
    expect(report.access).toBe('unreadable');
    expect(report.summary.score).toBeNull();
    const readability = first(report, 'structure.readability');
    expect(readability.severity).toBe('critical');
    expect(readability.message).toContain('Il ne s’agit pas d’un document numérisé');
    expect(first(report, 'structure.format').severity).toBe('pass');
    expect(first(report, 'content.pages-without-text').severity).toBe('unverified');
    expect(report.limits.map((limit) => limit.id)).toEqual(
      expect.arrayContaining(['coverage.unreadable', 'error.open']),
    );
  });

  it('signale un fichier tronqué', async () => {
    const { truncated } = await buildCorruptedPdfs();
    const report = await analyze(truncated);
    expect(report.access).toBe('unreadable');
    expect(first(report, 'structure.end-of-file')).toMatchObject({
      severity: 'critical',
      title: 'Fichier probablement tronqué',
    });
  });

  it('lit un fichier dont la table de références est cassée, en le signalant', async () => {
    const { badStartxref } = await buildCorruptedPdfs();
    const report = await analyze(badStartxref);
    expect(report.access).toBe('opened');
    expect(first(report, 'structure.readability').severity).toBe('pass');
    expect(first(report, 'structure.cross-reference')).toMatchObject({ severity: 'warning' });
  });
});

describe('validation de l’entrée', () => {
  it('refuse un fichier qui n’est pas un PDF, en nommant son type réel', async () => {
    const error = await rejection(analyze(makePng(10, 10), { fileName: 'photo.pdf' }));
    expect(error.code).toBe('not-pdf');
    expect(error.detail).toBe('une image PNG');
  });

  it('refuse un fichier de plus de 20 Mo', async () => {
    const huge = new Uint8Array(MAX_FILE_SIZE + 1);
    huge.set(new TextEncoder().encode('%PDF-1.7\n'));
    expect((await rejection(analyze(huge))).code).toBe('too-large');
  });

  it('analyse un objet File comme dans le navigateur', async () => {
    const file = new File([new Uint8Array(await buildTextPdf(1))], 'note.pdf', {
      type: 'application/pdf',
    });
    const stages: string[] = [];
    const report = await analyzePdf(file, {
      assets: NODE_ASSETS,
      onProgress: (progress) => stages.push(progress.stage),
    });
    expect(report.file.name).toBe('note.pdf');
    expect(stages[0]).toBe('reading');
    expect(stages.at(-1)).toBe('report');
  });
});

describe('limites, annulation et ressources', () => {
  it('identifie les pages non analysées quand les limites sont atteintes', async () => {
    const report = await analyze(await buildRichPdf(), { pageLimits: { text: 1, content: 1 } });
    const ids = report.limits.map((limit) => limit.id);
    expect(ids).toEqual(expect.arrayContaining(['coverage.text-limit', 'coverage.content-limit']));
    expect(report.limits.find((limit) => limit.id === 'coverage.text-limit')?.pages).toEqual([
      2, 3,
    ]);
    expect(plain(first(report, 'content.text-extraction').message)).toContain(
      '1 page analysée sur 3',
    );
  });

  it('s’interrompt sur annulation et libère le document', async () => {
    const controller = new AbortController();
    const promise = analyze(await buildRichPdf(), {
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.stage === 'pages') controller.abort();
      },
    });
    expect((await rejection(promise)).code).toBe('aborted');
  });

  it('libère les ressources après des analyses successives', async () => {
    for (const bytes of [
      await buildTextPdf(1),
      await buildScannedPdf(1),
      (await buildCorruptedPdfs()).headerOnly,
    ]) {
      await analyze(bytes);
      expect(openDocumentCount()).toBe(0);
    }
  });
});
