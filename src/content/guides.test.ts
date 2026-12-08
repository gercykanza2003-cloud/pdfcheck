import { describe, expect, it } from 'vitest';
import { CHECKS } from '@/lib/analysis/checks/registry';
import {
  ANALYZER_PAGE,
  getGuide,
  GUIDE_FOR_CHECK,
  GUIDE_GROUP_ORDER,
  GUIDES,
  guidePath,
} from './guides';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const slugs = GUIDES.map((guide) => guide.slug);

describe('registre des guides', () => {
  it('a des identifiants uniques et des URL en minuscules sans accents', () => {
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(guidePath('accessibilite-pdf')).toBe('/guides/accessibilite-pdf');
  });

  it('a des titres et des descriptions adaptés aux résultats de recherche', () => {
    for (const guide of GUIDES) {
      // Au-delà d'environ 60 caractères, Google tronque généralement le titre affiché.
      expect((guide.seoTitle ?? guide.title).length, guide.slug).toBeLessThanOrEqual(60);
      expect(guide.description.length, guide.slug).toBeGreaterThanOrEqual(70);
      expect(guide.description.length, guide.slug).toBeLessThanOrEqual(160);
    }
    expect(ANALYZER_PAGE.seoTitle.length).toBeLessThanOrEqual(60);
    expect(ANALYZER_PAGE.description.length).toBeLessThanOrEqual(160);
    const titles = GUIDES.map((guide) => guide.seoTitle ?? guide.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('a des dates de publication et de mise à jour cohérentes', () => {
    for (const guide of GUIDES) {
      expect(guide.published, guide.slug).toMatch(ISO_DATE);
      expect(guide.updated, guide.slug).toMatch(ISO_DATE);
      expect(guide.updated >= guide.published, guide.slug).toBe(true);
    }
  });

  it('relie chaque guide à d’autres guides existants', () => {
    for (const guide of GUIDES) {
      expect(guide.related.length, guide.slug).toBeGreaterThanOrEqual(2);
      expect(new Set(guide.related).size, guide.slug).toBe(guide.related.length);
      for (const slug of guide.related) {
        expect(slug, guide.slug).not.toBe(guide.slug);
        expect(slugs, `${guide.slug} → ${slug}`).toContain(slug);
      }
    }
    // Chaque guide est proposé par au moins un autre.
    const linked = new Set(GUIDES.flatMap((guide) => guide.related));
    for (const slug of slugs) expect(linked.has(slug), slug).toBe(true);
  });

  it('classe chaque guide dans un groupe affiché', () => {
    for (const guide of GUIDES) expect(GUIDE_GROUP_ORDER, guide.slug).toContain(guide.group);
  });

  it('refuse un identifiant de guide inconnu', () => {
    expect(() => getGuide('inconnu')).toThrow();
  });
});

describe('liens du rapport vers les guides', () => {
  const checkIds = new Set(CHECKS.map((check) => check.id));

  it('ne cite que des contrôles et des guides existants', () => {
    for (const [checkId, slug] of Object.entries(GUIDE_FOR_CHECK)) {
      expect(checkIds.has(checkId), checkId).toBe(true);
      expect(slugs, checkId).toContain(slug);
    }
  });

  it('couvre les contrôles de structure, de métadonnées et d’accessibilité', () => {
    for (const check of CHECKS) {
      if (
        /^(structure|metadata|accessibility)\./.test(check.id) &&
        check.id !== 'structure.version'
      ) {
        expect(GUIDE_FOR_CHECK[check.id], check.id).toBeDefined();
      }
    }
  });
});
