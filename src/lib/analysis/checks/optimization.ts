import { formatBytes } from '@/lib/utils/format';
import { FILE_SIZE } from '../constants';
import type { Check, DocumentFacts } from '../types';
import { info, pass } from './helpers';

const COMPRESSION_ADVICE =
  'Compressez les images (150 à 300 ppp selon l’usage) et supprimez les éléments inutiles avec la fonction d’optimisation de votre logiciel PDF.';

function doc(document: DocumentFacts | null): DocumentFacts {
  if (!document) throw new Error('Document non ouvert');
  return document;
}

export const optimizationChecks: Check[] = [
  {
    id: 'optimization.file-size',
    category: 'optimization',
    label: 'Poids du fichier',
    weight: 1,
    requires: [],
    run({ file }) {
      if (file.size > FILE_SIZE.heavy) {
        return [
          info(
            `Fichier volumineux (${formatBytes(file.size)})`,
            `Au-delà de ${formatBytes(FILE_SIZE.heavy)}, l’envoi par e-mail devient incertain : de nombreuses messageries d’entreprise limitent la taille des pièces jointes.`,
            { recommendation: COMPRESSION_ADVICE },
          ),
        ];
      }
      return [pass('Poids adapté à l’envoi', `${formatBytes(file.size)}.`)];
    },
  },
  {
    id: 'optimization.weight-per-page',
    category: 'optimization',
    label: 'Poids moyen par page',
    weight: 1,
    requires: ['opened'],
    run(facts) {
      const { pageCount } = doc(facts.document);
      if (pageCount === 0) return [];
      const perPage = facts.file.size / pageCount;
      if (perPage > FILE_SIZE.heavyPerPage) {
        return [
          info(
            `Poids élevé par page (${formatBytes(perPage)})`,
            `Le poids moyen par page dépasse ${formatBytes(FILE_SIZE.heavyPerPage)} : le document est long à télécharger et à afficher, surtout sur mobile.`,
            { recommendation: COMPRESSION_ADVICE },
          ),
        ];
      }
      return [pass('Poids par page raisonnable', `${formatBytes(perPage)} par page en moyenne.`)];
    },
  },
  {
    id: 'optimization.linearization',
    category: 'optimization',
    label: 'Affichage web rapide',
    weight: 0.5,
    requires: ['metadata'],
    run(facts) {
      const { linearized } = doc(facts.document);
      if (linearized) {
        return [
          pass(
            'Affichage web rapide activé',
            'La première page s’affiche avant la fin du téléchargement.',
          ),
        ];
      }
      if (facts.file.size < FILE_SIZE.linearizationUseful) return [];
      return [
        info(
          'Affichage web rapide désactivé',
          'Le document n’est pas linéarisé : un navigateur doit le télécharger entièrement avant d’afficher la première page.',
          {
            recommendation:
              'Activez l’option « Affichage web rapide » (Fast Web View) lors de l’enregistrement.',
          },
        ),
      ];
    },
  },
];
