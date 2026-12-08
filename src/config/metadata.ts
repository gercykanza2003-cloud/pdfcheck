import type { Metadata } from 'next';
import { siteConfig } from './site';

interface PageMetadataOptions {
  title: string;
  description: string;
  /** Chemin canonique, sans domaine (ex. « /guides »). */
  path: string;
  type?: 'website' | 'article';
  published?: string;
  updated?: string;
  /** Titre utilisé tel quel, sans le suffixe « · PDFCheck ». */
  absoluteTitle?: boolean;
  noIndex?: boolean;
}

/**
 * Image de partage générée au build (src/app/opengraph-image.tsx). Déclarée explicitement : une page
 * qui définit son propre `openGraph` n'hérite pas de l'image du segment racine.
 */
/** Longueur du suffixe « · PDFCheck » ajouté par le gabarit de titre (src/app/layout.tsx). */
const SUFFIX_LENGTH = ' · PDFCheck'.length;

const SHARE_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: 'PDFCheck — Analysez vos PDF en quelques secondes, directement dans votre navigateur',
  type: 'image/png',
};

/** Métadonnées complètes et cohérentes d'une page : titre, description, URL canonique, Open Graph. */
export function pageMetadata({
  title,
  description,
  path,
  type = 'website',
  published,
  updated,
  absoluteTitle = false,
  noIndex = false,
}: PageMetadataOptions): Metadata {
  return {
    // Au-delà d'environ 60 caractères, les moteurs tronquent le titre : le suffixe est alors omis.
    title: absoluteTitle || title.length + SUFFIX_LENGTH > 60 ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      locale: siteConfig.locale,
      siteName: siteConfig.name,
      title,
      description,
      url: path,
      images: [SHARE_IMAGE],
      ...(type === 'article' ? { publishedTime: published, modifiedTime: updated } : {}),
    },
    twitter: { card: 'summary_large_image', title, description, images: [SHARE_IMAGE] },
    ...(noIndex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** URL absolue d'un chemin du site (données structurées, plan du site). */
export function absoluteUrl(path: string): string {
  return new URL(path, siteConfig.url).toString();
}

/** Éditeur du site (données structurées). Logo : src/app/apple-icon.png, 180 × 180 px. */
export const ORGANIZATION = {
  '@type': 'Organization',
  '@id': `${siteConfig.url}/#organisation`,
  name: siteConfig.name,
  url: siteConfig.url,
  logo: `${siteConfig.url}/apple-icon.png`,
} as const;

export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
