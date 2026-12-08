/**
 * Configuration du site. Les informations légales marquées null DOIVENT être renseignées
 * avant la mise en ligne : les pages légales affichent un avertissement tant qu'elles manquent.
 */
export const siteConfig = {
  name: 'PDFCheck',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  locale: 'fr_FR',
  legal: {
    /** Raison sociale ou nom de l'éditeur. */
    publisherName: null as string | null,
    /** Forme juridique et capital (ex. « SAS au capital de 1 000 € »). */
    publisherStatus: null as string | null,
    address: null as string | null,
    /** RCS / SIREN. */
    registration: null as string | null,
    email: null as string | null,
    publicationDirector: null as string | null,
    /** Hébergeur retenu dans docs/ARCHITECTURE.md (à adapter si un autre est choisi). */
    host: {
      name: 'Cloudflare, Inc.',
      address: '101 Townsend St, San Francisco, CA 94107, États-Unis',
      website: 'https://www.cloudflare.com',
    },
    lastUpdate: '2026-12-01',
  },
} as const;

export const navigation = [
  { href: '/#controles', label: 'Contrôles' },
  { href: '/#avantages', label: 'Avantages' },
  { href: '/#faq', label: 'FAQ' },
  { href: '/guides', label: 'Guides' },
] as const;

export const legalNavigation = [
  { href: '/mentions-legales', label: 'Mentions légales' },
  { href: '/confidentialite', label: 'Confidentialité' },
  { href: '/conditions', label: 'Conditions d’utilisation' },
] as const;
