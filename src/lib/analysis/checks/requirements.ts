import type { DocumentOperation, PdfFacts, Requirement } from '../types';

export const OPERATION_LABELS: Record<DocumentOperation, string> = {
  metadata: 'les métadonnées',
  permissions: 'les permissions',
  markInfo: 'les informations de balisage',
  viewerPreferences: 'les préférences d’affichage',
  outline: 'les signets',
  attachments: 'les fichiers joints',
  javascript: 'les actions JavaScript du document',
  fields: 'les champs de formulaire',
};

export const LOCKED_REASON =
  'Le document est protégé par un mot de passe d’ouverture qui n’a pas été fourni : son contenu n’a pas pu être lu.';
const UNREADABLE_REASON =
  'PDF.js n’a pas pu ouvrir le document : ce point ne peut pas être vérifié.';

/**
 * Indique si une donnée nécessaire à un contrôle est disponible.
 * Retourne `null` si elle l'est, sinon la raison (affichée dans le résultat « non vérifié »).
 */
export function missingRequirement(facts: PdfFacts, requirement: Requirement): string | null {
  if (facts.access === 'password-required') return LOCKED_REASON;
  if (facts.access === 'unreadable') return UNREADABLE_REASON;
  switch (requirement) {
    case 'opened':
      return null;
    case 'text':
      return facts.pages.some((page) => page.text)
        ? null
        : 'Le texte n’a pu être analysé sur aucune page (lecture impossible ou hors des limites d’analyse).';
    case 'annotations':
      return facts.pages.some((page) => page.annotations)
        ? null
        : 'Les liens et annotations n’ont pu être analysés sur aucune page.';
    case 'content':
      return facts.pages.some((page) => page.content)
        ? null
        : 'Le contenu graphique (polices, images) n’a pu être analysé sur aucune page.';
    default:
      return facts.document?.unavailable.includes(requirement)
        ? `PDF.js n’a pas pu lire ${OPERATION_LABELS[requirement]} : ce point n’est pas vérifié.`
        : null;
  }
}
