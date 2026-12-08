import { describe, expect, it } from 'vitest';
import { resolveSiteVerification } from './site-verification';

describe('resolveSiteVerification', () => {
  it('n’émet aucune balise sans jeton', () => {
    expect(resolveSiteVerification({})).toBeUndefined();
    expect(resolveSiteVerification({ GOOGLE_SITE_VERIFICATION: '  ' })).toBeUndefined();
  });

  it('déclare les jetons Google et Bing', () => {
    expect(
      resolveSiteVerification({
        GOOGLE_SITE_VERIFICATION: 'abcDEF123_-xyz',
        BING_SITE_VERIFICATION: '0123456789ABCDEF0123456789ABCDEF',
      }),
    ).toEqual({
      google: 'abcDEF123_-xyz',
      other: { 'msvalidate.01': '0123456789ABCDEF0123456789ABCDEF' },
    });
  });

  it('extrait le jeton d’une balise collée en entier', () => {
    expect(
      resolveSiteVerification({
        GOOGLE_SITE_VERIFICATION: '<meta name="google-site-verification" content="abcDEF123456" />',
      }),
    ).toEqual({ google: 'abcDEF123456' });
  });

  it('refuse une valeur qui n’est pas un jeton', () => {
    expect(() => resolveSiteVerification({ BING_SITE_VERIFICATION: 'mon jeton' })).toThrow(
      /BING_SITE_VERIFICATION/,
    );
    expect(() => resolveSiteVerification({ GOOGLE_SITE_VERIFICATION: 'abc"><script>' })).toThrow(
      /GOOGLE_SITE_VERIFICATION/,
    );
  });
});
