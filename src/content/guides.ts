/** Guides publiés : une source unique pour les pages, la navigation, le plan du site et les données structurées. */
export interface GuideMeta {
  slug: string;
  /** Titre affiché (h1). */
  title: string;
  /** Balise <title>, rédigée pour les résultats de recherche (à défaut : `title`). */
  seoTitle?: string;
  /** Titre court pour les listes et le fil d'Ariane. */
  shortTitle: string;
  /** Meta description (160 caractères au plus) et résumé dans les listes. */
  description: string;
  /** Intention de recherche : sert au regroupement de la page des guides. */
  group: GuideGroup;
  /** Guides complémentaires proposés en fin de page (choisis, pas automatiques). */
  related: readonly string[];
  published: string;
  updated: string;
}

export type GuideGroup = 'diagnostiquer' | 'controler';

export const GUIDE_GROUPS: Record<GuideGroup, { title: string; description: string }> = {
  diagnostiquer: {
    title: 'Résoudre un problème',
    description:
      'Votre PDF refuse de s’ouvrir, son texte ne se sélectionne pas ou il semble numérisé.',
  },
  controler: {
    title: 'Contrôler un PDF avant de le diffuser',
    description:
      'Qualité technique, métadonnées et accessibilité : ce qu’il faut vérifier avant l’envoi.',
  },
};

/** Ordre d’affichage des groupes (index des guides, page d’accueil). */
export const GUIDE_GROUP_ORDER: readonly GuideGroup[] = ['diagnostiquer', 'controler'];

export const GUIDES: readonly GuideMeta[] = [
  {
    slug: 'pdf-ne-s-ouvre-pas',
    title: 'Pourquoi mon PDF ne s’ouvre-t-il pas ?',
    seoTitle: 'Pourquoi mon PDF ne s’ouvre-t-il pas ? Causes et solutions',
    shortTitle: 'PDF qui ne s’ouvre pas',
    description:
      'Fichier tronqué, faux PDF, structure endommagée, mot de passe, formulaire XFA, lecteur inadapté : trouver pourquoi un PDF ne s’ouvre pas et y remédier.',
    group: 'diagnostiquer',
    related: [
      'verifier-qualite-pdf',
      'savoir-si-un-pdf-est-scanne',
      'pdf-texte-non-selectionnable',
    ],
    published: '2026-12-07',
    updated: '2026-12-07',
  },
  {
    slug: 'savoir-si-un-pdf-est-scanne',
    title: 'Comment savoir si un PDF est scanné ?',
    seoTitle: 'Comment savoir si un PDF est scanné ? 5 tests simples',
    shortTitle: 'Savoir si un PDF est scanné',
    description:
      'Sélection, recherche, zoom, propriétés : les tests simples pour reconnaître un PDF numérisé et rendre son texte exploitable grâce à l’OCR.',
    group: 'diagnostiquer',
    related: ['pdf-texte-non-selectionnable', 'accessibilite-pdf', 'verifier-qualite-pdf'],
    published: '2026-12-02',
    updated: '2026-12-02',
  },
  {
    slug: 'pdf-texte-non-selectionnable',
    title: 'Pourquoi mon PDF ne contient-il pas de texte sélectionnable ?',
    seoTitle: 'Texte d’un PDF non sélectionnable : 5 causes et solutions',
    shortTitle: 'PDF sans texte sélectionnable',
    description:
      'Numérisation, texte vectorisé, page aplatie, polices mal encodées, restrictions de copie : les causes d’un texte impossible à sélectionner et leurs solutions.',
    group: 'diagnostiquer',
    related: ['savoir-si-un-pdf-est-scanne', 'verifier-qualite-pdf', 'accessibilite-pdf'],
    published: '2026-12-02',
    updated: '2026-12-02',
  },
  {
    slug: 'verifier-qualite-pdf',
    title: 'Comment vérifier la qualité d’un PDF ?',
    seoTitle: 'Vérifier la qualité d’un PDF : critères et checklist',
    shortTitle: 'Vérifier la qualité d’un PDF',
    description:
      'Structure, polices, résolution des images, pages, poids, texte : les critères d’un PDF fiable à l’impression, à l’écran et à l’archivage, avec une checklist.',
    group: 'controler',
    related: ['verifier-metadonnees-pdf', 'accessibilite-pdf', 'pdf-ne-s-ouvre-pas'],
    published: '2026-12-07',
    updated: '2026-12-07',
  },
  {
    slug: 'verifier-metadonnees-pdf',
    title: 'Vérifier les métadonnées d’un PDF',
    seoTitle: 'Vérifier et modifier les métadonnées d’un PDF',
    shortTitle: 'Vérifier les métadonnées',
    description:
      'Titre, auteur, langue, dates, XMP : à quoi servent les métadonnées d’un PDF, comment les consulter, les corriger et les nettoyer avant diffusion.',
    group: 'controler',
    related: ['verifier-qualite-pdf', 'accessibilite-pdf', 'savoir-si-un-pdf-est-scanne'],
    published: '2026-12-02',
    updated: '2026-12-02',
  },
  {
    slug: 'accessibilite-pdf',
    title: 'Accessibilité d’un PDF : comprendre et vérifier',
    seoTitle: 'Accessibilité d’un PDF : comprendre et vérifier (WCAG, RGAA)',
    shortTitle: 'Accessibilité d’un PDF',
    description:
      'Balisage, ordre de lecture, textes alternatifs, langue : ce qui rend un PDF accessible, les référentiels WCAG, RGAA et PDF/UA, et comment le vérifier.',
    group: 'controler',
    related: ['verifier-metadonnees-pdf', 'savoir-si-un-pdf-est-scanne', 'verifier-qualite-pdf'],
    published: '2026-12-02',
    updated: '2026-12-07',
  },
];

export const guidePath = (slug: string) => `/guides/${slug}`;

export function getGuide(slug: string): GuideMeta {
  const guide = GUIDES.find((item) => item.slug === slug);
  if (!guide) throw new Error(`Guide inconnu : ${slug}`);
  return guide;
}

/** Page d'analyse dédiée. */
export const ANALYZER_PAGE = {
  path: '/analyser-un-pdf-en-ligne',
  title: 'Analyser un PDF en ligne, sans l’envoyer',
  seoTitle: 'Analyser un PDF en ligne gratuitement, sans l’envoyer',
  shortTitle: 'Analyser un PDF en ligne',
  description:
    'Analysez un PDF en ligne sans le téléverser : l’analyse se fait dans votre navigateur. Score de diagnostic, recommandations et rapport PDF téléchargeable.',
  updated: '2026-12-07',
} as const;

/** Date de dernière mise à jour du contenu de la page d'accueil et de la page des guides (plan du site). */
export const HOME_UPDATED = '2026-12-07';

/**
 * Guide le plus utile pour comprendre ou corriger le résultat d'un contrôle (lien depuis le rapport).
 * Les identifiants sont vérifiés par un test : un contrôle renommé casse la correspondance.
 */
export const GUIDE_FOR_CHECK: Readonly<Record<string, string>> = {
  'structure.format': 'pdf-ne-s-ouvre-pas',
  'structure.readability': 'pdf-ne-s-ouvre-pas',
  'structure.cross-reference': 'pdf-ne-s-ouvre-pas',
  'structure.end-of-file': 'pdf-ne-s-ouvre-pas',
  'structure.incremental-updates': 'verifier-metadonnees-pdf',
  'forms.xfa': 'pdf-ne-s-ouvre-pas',
  'security.password-protection': 'pdf-ne-s-ouvre-pas',
  'security.permissions': 'pdf-texte-non-selectionnable',
  'content.text-extraction': 'pdf-texte-non-selectionnable',
  'content.pages-without-text': 'savoir-si-un-pdf-est-scanne',
  'fonts.embedding': 'verifier-qualite-pdf',
  'fonts.type3': 'verifier-qualite-pdf',
  'images.resolution': 'verifier-qualite-pdf',
  'images.oversized': 'verifier-qualite-pdf',
  'pages.sizes': 'verifier-qualite-pdf',
  'pages.orientation': 'verifier-qualite-pdf',
  'pages.rotation': 'verifier-qualite-pdf',
  'optimization.file-size': 'verifier-qualite-pdf',
  'optimization.weight-per-page': 'verifier-qualite-pdf',
  'optimization.linearization': 'verifier-qualite-pdf',
  'metadata.presence': 'verifier-metadonnees-pdf',
  'metadata.title': 'verifier-metadonnees-pdf',
  'metadata.author': 'verifier-metadonnees-pdf',
  'metadata.subject-keywords': 'verifier-metadonnees-pdf',
  'metadata.dates': 'verifier-metadonnees-pdf',
  'metadata.xmp': 'verifier-metadonnees-pdf',
  'accessibility.tagged': 'accessibilite-pdf',
  'accessibility.language': 'accessibilite-pdf',
  'accessibility.display-title': 'accessibilite-pdf',
  'accessibility.bookmarks': 'accessibilite-pdf',
  'accessibility.alt-text': 'accessibilite-pdf',
};
