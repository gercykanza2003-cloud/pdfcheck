import large from '@/assets/exemple-rapport-pdfcheck-1200.webp';
import small from '@/assets/exemple-rapport-pdfcheck-800.webp';

/**
 * Capture d'un vrai rapport, obtenu sur un document de démonstration généré (aucune donnée réelle), en deux
 * largeurs pour le `srcset`. Régénérée par e2e/capture.spec.ts quand l'apparence du rapport change.
 */
export const REPORT_EXAMPLE = {
  large,
  small,
  alt: 'Début d’un rapport PDFCheck : nom du fichier analysé, boutons de téléchargement du rapport, score de diagnostic sur 100, nombre de contrôles réussis, d’avertissements et de problèmes détectés, informations du document.',
  caption:
    'Le début du rapport obtenu pour un document de démonstration, généré pour l’exemple : il ne contient aucune donnée réelle.',
} as const;
