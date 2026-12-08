import { plural } from '@/lib/utils/format';
import type { Check, DocumentFacts } from '../types';
import { info, pass } from './helpers';

function doc(document: DocumentFacts | null): DocumentFacts {
  if (!document) throw new Error('Document non ouvert');
  return document;
}

export const formChecks: Check[] = [
  {
    id: 'forms.xfa',
    category: 'forms',
    label: 'Technologie XFA obsolète',
    weight: 3,
    requires: ['metadata'],
    run(facts) {
      const { forms } = doc(facts.document);
      if (forms.pureXfa) {
        return [
          {
            severity: 'critical',
            title: 'Formulaire XFA dynamique',
            message:
              'Le contenu est généré par un formulaire XFA, une technologie abandonnée : navigateurs, Aperçu (macOS) et applications mobiles n’affichent qu’un message d’erreur à la place du document.',
            recommendation:
              'Convertissez le formulaire en AcroForm (formulaire PDF standard) ou en PDF statique.',
          },
        ];
      }
      if (forms.xfa) {
        return [
          {
            severity: 'warning',
            title: 'Formulaire XFA hybride',
            message:
              'Le document contient un formulaire XFA en plus du formulaire PDF standard. Selon le lecteur, la version affichée peut différer, et XFA est retiré de la norme PDF 2.0.',
            recommendation:
              'Supprimez la couche XFA et conservez uniquement le formulaire AcroForm.',
          },
        ];
      }
      if (!forms.acroForm) return [];
      return [
        pass(
          'Formulaire standard',
          'Le formulaire utilise la technologie AcroForm, largement prise en charge.',
        ),
      ];
    },
  },
  {
    id: 'forms.fields',
    category: 'forms',
    label: 'Champs interactifs',
    weight: 1,
    requires: ['fields'],
    run(facts) {
      const { forms } = doc(facts.document);
      if (forms.fieldCount === 0) return [];
      return [
        info(
          `Formulaire interactif : ${plural(forms.fieldCount, 'champ')}`,
          'Le document peut être rempli directement à l’écran. Vérifiez que chaque champ possède une info-bulle explicite, utilisée par les lecteurs d’écran.',
        ),
      ];
    },
  },
];
