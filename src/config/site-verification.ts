import type { Metadata } from 'next';

/**
 * Jetons de validation des outils pour webmasters, lus au build : Google Search Console
 * (`GOOGLE_SITE_VERIFICATION`, balise `google-site-verification`) et Bing Webmaster Tools
 * (`BING_SITE_VERIFICATION`, balise `msvalidate.01`). Facultatifs : sans eux, aucune balise n'est émise
 * (la validation peut aussi passer par le DNS). On accepte la balise complète collée par erreur.
 */
export function resolveSiteVerification(
  env: Readonly<Record<string, string | undefined>>,
): Metadata['verification'] {
  const google = readToken(env, 'GOOGLE_SITE_VERIFICATION');
  const bing = readToken(env, 'BING_SITE_VERIFICATION');
  if (!google && !bing) return undefined;
  return {
    ...(google ? { google } : {}),
    ...(bing ? { other: { 'msvalidate.01': bing } } : {}),
  };
}

const TOKEN = /^[A-Za-z0-9_-]{8,128}$/;

function readToken(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined {
  const raw = env[name]?.trim();
  if (!raw) return undefined;
  const token = /content\s*=\s*["']([^"']*)["']/i.exec(raw)?.[1]?.trim() ?? raw;
  if (!TOKEN.test(token)) {
    throw new Error(
      `${name} doit contenir uniquement le jeton de validation (valeur de l’attribut content de la balise fournie), reçu « ${raw} ».`,
    );
  }
  return token;
}
