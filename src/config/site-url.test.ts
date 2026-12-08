import { describe, expect, it } from 'vitest';
import { LOCAL_SITE_URL, resolveSiteUrl } from './site-url';

describe('URL publique du site', () => {
  it('utilise NEXT_PUBLIC_SITE_URL, normalisée sans barre oblique finale', () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: ' https://pdfcheck.pages.dev/ ' })).toEqual({
      url: 'https://pdfcheck.pages.dev',
      source: 'NEXT_PUBLIC_SITE_URL',
    });
    expect(
      resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'https://www.exemple.fr', CF_PAGES: '1' }).url,
    ).toBe('https://www.exemple.fr');
  });

  it('retombe sur localhost hors de Cloudflare Pages', () => {
    expect(resolveSiteUrl({})).toEqual({ url: LOCAL_SITE_URL, source: 'default' });
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'http://localhost:4173' }).url).toBe(
      'http://localhost:4173',
    );
  });

  it('exige la variable lors d’un build Cloudflare Pages', () => {
    expect(() => resolveSiteUrl({ CF_PAGES: '1' })).toThrow(
      /NEXT_PUBLIC_SITE_URL n’est pas défini/,
    );
  });

  it('refuse une adresse invalide, non sécurisée ou avec un chemin', () => {
    expect(() => resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'pdfcheck.pages.dev' })).toThrow(
      /URL valide/,
    );
    expect(() => resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'http://pdfcheck.pages.dev' })).toThrow(
      /https/,
    );
    expect(() => resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'https://exemple.fr/pdfcheck' })).toThrow(
      /adresse racine/,
    );
  });
});
