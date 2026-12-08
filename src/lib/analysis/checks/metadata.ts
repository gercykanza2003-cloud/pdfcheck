import { formatDate, formatList } from '@/lib/utils/format';
import type { Check, DocumentFacts } from '../types';
import { info, pass } from './helpers';

const PROPERTIES_ADVICE =
  'Renseignez-le dans les propriétés du document (Fichier › Propriétés) ou dans les options d’export de votre logiciel.';

/** Titres qui ressemblent à un nom de fichier ou à un libellé généré automatiquement. */
const FILENAME_LIKE_TITLE =
  /(\.(docx?|xlsx?|pptx?|odt|ods|odp|pages|indd|ai|psd|rtf|txt|pdf)$)|^(microsoft (word|powerpoint|excel) - )|^(untitled|sans titre|document\d*|doc\d+)$/i;

const INFO_FIELD_LABELS: Record<string, string> = {
  Title: 'titre',
  Author: 'auteur',
  Subject: 'sujet',
  Keywords: 'mots-clés',
  Creator: 'application',
  Producer: 'producteur',
  CreationDate: 'date de création',
  ModDate: 'date de modification',
  Trapped: 'recouvrement',
};

const ONE_MINUTE = 60_000;
const ONE_DAY = 24 * 60 * ONE_MINUTE;

/** Le contrôle ne s'exécute que si les métadonnées ont été lues (`requires: ['metadata']`). */
function doc(document: DocumentFacts | null): DocumentFacts {
  if (!document) throw new Error('Document non ouvert');
  return document;
}

export const metadataChecks: Check[] = [
  {
    id: 'metadata.presence',
    category: 'metadata',
    label: 'Présence des métadonnées',
    weight: 1.5,
    requires: ['metadata'],
    run(facts) {
      const { info: documentInfo, xmp } = doc(facts.document);
      const fields = documentInfo.fields.map(
        (field) => INFO_FIELD_LABELS[field] ?? `champ personnalisé « ${field} »`,
      );
      if (fields.length === 0 && !xmp.present) {
        return [
          {
            severity: 'warning',
            title: 'Aucune métadonnée',
            message:
              'Le document ne contient ni dictionnaire d’informations renseigné, ni métadonnées XMP : titre, auteur et dates sont inconnus des logiciels et des moteurs de recherche.',
            recommendation: `Renseignez au moins le titre. ${PROPERTIES_ADVICE}`,
          },
        ];
      }
      const parts = [
        fields.length > 0
          ? `Dictionnaire d’informations : ${formatList(fields)}.`
          : 'Dictionnaire d’informations : vide.',
        xmp.present ? 'Métadonnées XMP : présentes.' : 'Métadonnées XMP : absentes.',
      ];
      return [pass('Métadonnées présentes', parts.join(' '))];
    },
  },
  {
    id: 'metadata.title',
    category: 'metadata',
    label: 'Titre du document',
    weight: 2,
    requires: ['metadata'],
    run(facts) {
      const { info: documentInfo, xmp } = doc(facts.document);
      const title = documentInfo.title ?? xmp.title;
      if (!title) {
        return [
          {
            severity: 'warning',
            title: 'Titre du document absent',
            message:
              'Ni le dictionnaire d’informations ni les métadonnées XMP ne déclarent de titre : lecteurs PDF, onglets de navigateur et moteurs de recherche afficheront le nom du fichier.',
            recommendation: PROPERTIES_ADVICE,
          },
        ];
      }
      const source = documentInfo.title ? 'dictionnaire d’informations' : 'métadonnées XMP';
      if (FILENAME_LIKE_TITLE.test(title)) {
        return [
          info(
            'Titre peu descriptif',
            `Le titre « ${title} » (${source}) ressemble à un nom de fichier ou à un libellé automatique.`,
            {
              recommendation: `Remplacez-le par un titre explicite. ${PROPERTIES_ADVICE}`,
            },
          ),
        ];
      }
      return [pass('Titre renseigné', `« ${title} » (${source}).`)];
    },
  },
  {
    id: 'metadata.author',
    category: 'metadata',
    label: 'Auteur',
    weight: 0.5,
    requires: ['metadata'],
    run(facts) {
      const { info: documentInfo, xmp } = doc(facts.document);
      if (documentInfo.author) {
        return [
          pass(
            'Auteur renseigné',
            `« ${documentInfo.author} » (dictionnaire d’informations). Vérifiez que cette mention peut accompagner une diffusion publique.`,
          ),
        ];
      }
      if (xmp.creators.length > 0) {
        return [
          pass(
            'Auteur renseigné',
            `« ${xmp.creators.join(', ')} » (métadonnées XMP). Vérifiez que cette mention peut accompagner une diffusion publique.`,
          ),
        ];
      }
      return [
        info(
          'Aucun auteur déclaré',
          'Ni le dictionnaire d’informations ni les métadonnées XMP n’indiquent d’auteur. Ce n’est pas une anomalie ; renseignez-le si le document doit être attribué.',
        ),
      ];
    },
  },
  {
    id: 'metadata.subject-keywords',
    category: 'metadata',
    label: 'Sujet et mots-clés',
    weight: 0.5,
    requires: ['metadata'],
    run(facts) {
      const { subject, keywords } = doc(facts.document).info;
      if (subject || keywords) {
        return [
          pass(
            'Description renseignée',
            [subject && `Sujet : « ${subject} »`, keywords && `Mots-clés : « ${keywords} »`]
              .filter(Boolean)
              .join(' · '),
          ),
        ];
      }
      return [
        info(
          'Sujet et mots-clés absents',
          'Ces métadonnées facultatives facilitent la recherche documentaire et le référencement.',
          { recommendation: PROPERTIES_ADVICE },
        ),
      ];
    },
  },
  {
    id: 'metadata.dates',
    category: 'metadata',
    label: 'Cohérence des dates',
    weight: 1,
    requires: ['metadata'],
    run(facts) {
      const { creationDate, modificationDate, creationDateRaw, modificationDateRaw } = doc(
        facts.document,
      ).info;
      const malformed = [
        creationDateRaw && !creationDate ? 'création' : null,
        modificationDateRaw && !modificationDate ? 'modification' : null,
      ].filter((value): value is string => value !== null);
      if (malformed.length > 0) {
        return [
          {
            severity: 'warning',
            title: 'Date mal formée',
            message: `La date de ${malformed.join(' et de ')} ne respecte pas le format défini par la norme PDF. Certains logiciels l’afficheront mal ou l’ignoreront.`,
            recommendation:
              'Réenregistrez le document avec un logiciel à jour pour régénérer les métadonnées.',
          },
        ];
      }
      if (!creationDate && !modificationDate) {
        return [
          info(
            'Dates absentes',
            'Le document n’indique ni date de création ni date de modification.',
          ),
        ];
      }
      const now = new Date(facts.analysis.analyzedAt).getTime();
      const future = [creationDate, modificationDate].some(
        (date) => date && new Date(date).getTime() > now + ONE_DAY,
      );
      if (future) {
        return [
          {
            severity: 'warning',
            title: 'Date située dans le futur',
            message:
              'Une date du document est postérieure à la date d’analyse : l’horloge du poste de création était probablement déréglée.',
            recommendation: 'Vérifiez la date système du poste et réenregistrez le document.',
          },
        ];
      }
      if (
        creationDate &&
        modificationDate &&
        new Date(modificationDate).getTime() < new Date(creationDate).getTime() - ONE_MINUTE
      ) {
        return [
          {
            severity: 'warning',
            title: 'Dates incohérentes',
            message: `La date de modification (${formatDate(modificationDate)}) précède la date de création (${formatDate(creationDate)}).`,
            recommendation: 'Réenregistrez le document pour régénérer ses métadonnées.',
          },
        ];
      }
      const parts = [
        creationDate && `Créé le ${formatDate(creationDate)}`,
        modificationDate && `modifié le ${formatDate(modificationDate)}`,
      ].filter(Boolean);
      return [pass('Dates cohérentes', `${parts.join(', ')}.`)];
    },
  },
  {
    id: 'metadata.xmp',
    category: 'metadata',
    label: 'Cohérence des métadonnées XMP',
    weight: 0.5,
    requires: ['metadata'],
    run(facts) {
      const { info: documentInfo, xmp } = doc(facts.document);
      if (!xmp.present) return [];
      const divergences: string[] = [];
      if (documentInfo.title && xmp.title && documentInfo.title !== xmp.title) {
        divergences.push(`titre : « ${documentInfo.title} » / « ${xmp.title} » (XMP)`);
      }
      if (
        documentInfo.author &&
        xmp.creators.length > 0 &&
        !xmp.creators.includes(documentInfo.author)
      ) {
        divergences.push(
          `auteur : « ${documentInfo.author} » / « ${xmp.creators.join(', ')} » (XMP)`,
        );
      }
      if (divergences.length > 0) {
        return [
          info(
            'Métadonnées divergentes',
            'Le dictionnaire d’informations et les métadonnées XMP se contredisent : selon le logiciel, l’une ou l’autre version sera affichée.',
            {
              recommendation:
                'Harmonisez les métadonnées en réenregistrant les propriétés du document.',
              details: divergences,
            },
          ),
        ];
      }
      return [
        pass(
          'Métadonnées XMP cohérentes',
          'Les métadonnées XMP ne contredisent pas le dictionnaire d’informations.',
        ),
      ];
    },
  },
];
