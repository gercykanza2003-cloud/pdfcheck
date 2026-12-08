import type { CategoryId } from './types';

export interface CategoryDefinition {
  id: CategoryId;
  label: string;
  description: string;
}

/** Ordre d'affichage des catégories, dans le rapport comme sur la page d'accueil. */
export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    id: 'structure',
    label: 'Structure',
    description: 'Type réel du fichier, lisibilité, version PDF et intégrité de la structure.',
  },
  {
    id: 'content',
    label: 'Texte et liens',
    description: 'Extraction du texte, pages sans texte extractible et liens.',
  },
  {
    id: 'metadata',
    label: 'Métadonnées',
    description: 'Présence des métadonnées, titre, auteur, dates et XMP.',
  },
  {
    id: 'security',
    label: 'Sécurité',
    description:
      'Mot de passe, chiffrement, restrictions, JavaScript, fichiers joints et actions automatiques.',
  },
  {
    id: 'accessibility',
    label: 'Accessibilité',
    description: 'Indices techniques : balisage, langue, signets et textes alternatifs.',
  },
  {
    id: 'pages',
    label: 'Pages',
    description: 'Nombre de pages, formats, orientations et rotations.',
  },
  {
    id: 'fonts',
    label: 'Polices',
    description: 'Incorporation des polices, polices Type 3 et doublons.',
  },
  {
    id: 'images',
    label: 'Images',
    description: 'Résolution effective de chaque image à sa taille d’affichage.',
  },
  {
    id: 'forms',
    label: 'Formulaires',
    description: 'Formulaires interactifs et technologie XFA obsolète.',
  },
  {
    id: 'optimization',
    label: 'Optimisation',
    description: 'Poids du fichier, poids par page et affichage web rapide.',
  },
];

const BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

export function getCategory(id: CategoryId): CategoryDefinition {
  const category = BY_ID.get(id);
  if (!category) throw new Error(`Catégorie inconnue : ${id}`);
  return category;
}
