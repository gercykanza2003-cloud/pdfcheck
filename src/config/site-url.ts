/** URL publique par défaut : développement local et tests de bout en bout. */
export const LOCAL_SITE_URL = 'http://localhost:3000';

export interface SiteUrl {
  /** Origine du site, sans barre oblique finale (ex. « https://pdfcheck.pages.dev »). */
  url: string;
  source: 'NEXT_PUBLIC_SITE_URL' | 'default';
}

const HELP =
  'Définissez la variable d’environnement NEXT_PUBLIC_SITE_URL avec l’adresse publique du site, par exemple https://pdfcheck.pages.dev (Cloudflare Pages : paramètres du projet, variables des environnements Production et Preview), puis relancez le déploiement.';

/**
 * URL publique du site, utilisée pour les URL canoniques, le plan du site, robots.txt et Open Graph.
 * Sur Cloudflare Pages (variable CF_PAGES), elle est obligatoire : un site publié avec des URL canoniques
 * pointant vers localhost serait mal référencé. Ailleurs (développement, tests), localhost par défaut.
 */
export function resolveSiteUrl(env: Readonly<Record<string, string | undefined>>): SiteUrl {
  const raw = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) {
    if (env.CF_PAGES) throw new Error(`NEXT_PUBLIC_SITE_URL n’est pas défini. ${HELP}`);
    return { url: LOCAL_SITE_URL, source: 'default' };
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`NEXT_PUBLIC_SITE_URL n’est pas une URL valide (« ${raw} »). ${HELP}`);
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
    throw new Error(`NEXT_PUBLIC_SITE_URL doit commencer par https:// (« ${raw} »). ${HELP}`);
  }
  if (
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error(
      `NEXT_PUBLIC_SITE_URL doit être l’adresse racine du site, sans chemin ni paramètre (« ${raw} »). ${HELP}`,
    );
  }
  return { url: parsed.origin, source: 'NEXT_PUBLIC_SITE_URL' };
}
