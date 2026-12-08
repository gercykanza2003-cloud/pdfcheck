import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants';
import { ensureAssets } from './scripts/copy-assets.mjs';
import { resolveSiteUrl } from './src/config/site-url';

/**
 * PDFCheck est un export 100 % statique (`output: 'export'`) : aucun code serveur n'est déployé.
 * C'est la garantie technique qu'aucun fichier utilisateur ne peut être reçu par un serveur, et ce qui
 * permet un hébergement statique gratuit (Cloudflare Pages).
 */
export default async function config(phase: string): Promise<NextConfig> {
  const building = phase === PHASE_PRODUCTION_BUILD;
  if (building || phase === PHASE_DEVELOPMENT_SERVER) {
    // Assets pdf.js et police du rapport : générés s'ils manquent, même si `next build` est lancé
    // directement (sans `pnpm build` ni son script prebuild).
    await ensureAssets();
  }
  // Échoue explicitement sur Cloudflare Pages si l'URL publique manque ou est invalide.
  const site = resolveSiteUrl(process.env);
  // La configuration est évaluée par plusieurs processus du build : un seul avertissement suffit.
  if (building && site.source === 'default' && !process.env.PDFCHECK_SITE_URL_WARNED) {
    process.env.PDFCHECK_SITE_URL_WARNED = '1';
    console.warn(
      `[PDFCheck] NEXT_PUBLIC_SITE_URL non défini : URL canoniques et plan du site pointent vers ${site.url}. À définir pour la production.`,
    );
  }

  return {
    output: 'export',
    reactStrictMode: true,
    images: { unoptimized: true },
    // Valeur validée et normalisée, intégrée au build (pages, plan du site, robots.txt).
    env: { NEXT_PUBLIC_SITE_URL: site.url },
  };
}
