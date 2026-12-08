import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/config/metadata';
import { legalNavigation, siteConfig } from '@/config/site';
import { ANALYZER_PAGE, GUIDES, guidePath, HOME_UPDATED } from '@/content/guides';
import { REPORT_EXAMPLE } from '@/content/report-example';

export const dynamic = 'force-static';

/**
 * Plan du site : uniquement des pages indexables, avec la date de dernière modification réelle de leur
 * contenu (Google ne s'y fie que si elle est exacte : la mettre à jour à chaque modification de fond).
 * `changefreq` et `priority` sont omis : Google les ignore.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const latestGuide = GUIDES.reduce(
    (latest, guide) => (guide.updated > latest ? guide.updated : latest),
    HOME_UPDATED,
  );
  return [
    { url: absoluteUrl('/'), lastModified: HOME_UPDATED },
    {
      url: absoluteUrl(ANALYZER_PAGE.path),
      lastModified: ANALYZER_PAGE.updated,
      images: [absoluteUrl(REPORT_EXAMPLE.large.src)],
    },
    { url: absoluteUrl('/guides'), lastModified: latestGuide },
    ...GUIDES.map((guide) => ({
      url: absoluteUrl(guidePath(guide.slug)),
      lastModified: guide.updated,
    })),
    ...legalNavigation.map((page) => ({
      url: absoluteUrl(page.href),
      lastModified: siteConfig.legal.lastUpdate,
    })),
  ];
}
