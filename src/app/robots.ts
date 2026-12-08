import type { MetadataRoute } from 'next';
import { siteConfig } from '@/config/site';

export const dynamic = 'force-static';

/**
 * Tout est explorable. La page /rapport (vide sans analyse en cours) est exclue de l'index par sa balise
 * `noindex` : la bloquer ici empêcherait les robots de lire cette balise.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
