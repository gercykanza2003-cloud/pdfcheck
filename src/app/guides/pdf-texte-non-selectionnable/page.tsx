import Link from 'next/link';
import { ResponsiveTable } from '@/components/ui/ResponsiveTable';
import { getGuide } from '@/content/guides';
import { CheckName } from '../_components/checks';
import { GuideLayout, Note, type GuideSection, guideMetadata } from '../_components/GuideLayout';

const guide = getGuide('pdf-texte-non-selectionnable');

export const metadata = guideMetadata(guide);

const SUMMARY: ReadonlyArray<{ symptom: string; cause: string; remedy: string }> = [
  {
    symptom: 'Rien ne se sélectionne, le texte devient flou au zoom',
    cause: 'Page numérisée ou photographiée',
    remedy: 'Reconnaissance de caractères (OCR)',
  },
  {
    symptom: 'Rien ne se sélectionne, le texte reste net au zoom',
    cause: 'Texte vectorisé (converti en contours)',
    remedy: 'Réexporter depuis la source sans vectoriser le texte',
  },
  {
    symptom: 'Rien ne se sélectionne sur des pages issues d’un export ou d’une compression',
    cause: 'Page aplatie ou imprimée en image',
    remedy: 'Régénérer le PDF depuis le document d’origine',
  },
  {
    symptom: 'La sélection fonctionne mais le texte copié est incohérent',
    cause: 'Polices sans correspondance Unicode',
    remedy: 'Réexporter avec des polices incorporées et correctement encodées',
  },
  {
    symptom: 'La sélection fonctionne mais la copie est refusée',
    cause: 'Restrictions d’usage définies par l’auteur',
    remedy: 'Demander une version sans restriction à l’auteur',
  },
];

const sections: GuideSection[] = [
  {
    id: 'premier-reflexe',
    title: 'Premier réflexe : vérifier l’outil de sélection',
    content: (
      <p>
        Avant de soupçonner le document, vérifiez que votre lecteur PDF est en mode sélection de
        texte et non en mode « main » (déplacement de la page). Essayez aussi un autre lecteur :
        votre navigateur web ouvre les PDF et permet de tester la sélection en quelques secondes.
      </p>
    ),
  },
  {
    id: 'numerisation',
    title: 'Cause n° 1 : la page est une image',
    content: (
      <>
        <p>
          C’est le cas le plus fréquent : document scanné, photographié avec un smartphone, capture
          d’écran enregistrée en PDF. La page ne contient qu’une image ; les mots que vous voyez
          n’existent pas pour l’ordinateur.
        </p>
        <p>
          <strong>Solution :</strong> appliquer une reconnaissance optique de caractères (OCR). Le
          guide{' '}
          <Link href="/guides/savoir-si-un-pdf-est-scanne">
            comment savoir si un PDF est scanné
          </Link>{' '}
          détaille les tests et les outils.
        </p>
      </>
    ),
  },
  {
    id: 'vectorisation',
    title: 'Cause n° 2 : le texte a été vectorisé',
    content: (
      <>
        <p>
          Les logiciels de mise en page et de dessin permettent de convertir le texte en contours («
          vectoriser », « créer les contours »). Cette pratique, courante pour les fichiers destinés
          à l’imprimeur, supprime les caractères : il ne reste que des formes. Le texte reste
          parfaitement net à tous les niveaux de zoom, ce qui le distingue d’une numérisation.
        </p>
        <p>
          <strong>Solution :</strong> réexporter depuis le fichier source sans vectoriser le texte,
          en incorporant les polices. L’OCR fonctionne aussi, mais elle introduit des erreurs
          évitables.
        </p>
      </>
    ),
  },
  {
    id: 'aplatissement',
    title: 'Cause n° 3 : la page a été aplatie ou imprimée en image',
    content: (
      <>
        <p>
          Certaines manipulations transforment chaque page en image : l’option d’impression « en
          tant qu’image » proposée par certains lecteurs, l’export de diapositives au format image,
          ou des outils de compression qui « rasterisent » les pages pour gagner de la place.
        </p>
        <p>
          <strong>Solution :</strong> revenir au document d’origine et produire un nouveau PDF avec
          la fonction d’export de son logiciel, plutôt qu’en passant par une imprimante virtuelle ou
          un outil de compression.
        </p>
      </>
    ),
  },
  {
    id: 'encodage',
    title: 'Cause n° 4 : le texte se sélectionne, mais la copie est incohérente',
    content: (
      <>
        <p>
          Ici, le texte existe bien, mais les polices du document n’indiquent pas à quel caractère
          Unicode correspond chaque glyphe. Le copier-coller produit alors des symboles sans
          rapport, la recherche échoue et les lecteurs d’écran énoncent des suites de caractères
          incompréhensibles. Les polices de type 3 et certains encodages personnalisés sont souvent
          en cause.
        </p>
        <p>
          <strong>Solution :</strong> réexporter le document depuis sa source en incorporant
          complètement les polices, ou avec un autre logiciel de création de PDF. En dernier
          recours, une OCR reconstitue le texte. Pour contrôler les polices d’un fichier, voir{' '}
          <Link href="/guides/verifier-qualite-pdf#polices">la vérification des polices</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'restrictions',
    title: 'Cause n° 5 : la copie est interdite par l’auteur',
    content: (
      <>
        <p>
          Un PDF peut s’ouvrir librement tout en restreignant certaines actions : impression,
          modification, copie du contenu. Selon le lecteur utilisé, la sélection reste possible mais
          la copie est refusée, ou la sélection elle-même est désactivée.
        </p>
        <p>
          <strong>Solution :</strong> demander une version sans restriction à l’auteur du document.
          Contourner une restriction sans en avoir le droit peut enfreindre les conditions de
          diffusion du document.
        </p>
        <Note title="Restrictions et accessibilité">
          <p>
            Une restriction de copie peut aussi empêcher les technologies d’assistance de lire le
            texte, selon les droits accordés. PDFCheck signale ce cas lorsqu’il est déclaré dans le
            fichier.
          </p>
        </Note>
      </>
    ),
  },
  {
    id: 'pdfcheck',
    title: 'Identifier la cause en une analyse',
    content: (
      <>
        <p>
          Déposez le document sur{' '}
          <Link href="/analyser-un-pdf-en-ligne">la page d’analyse de PDFCheck</Link> : l’analyse a
          lieu dans votre navigateur. Le rapport oriente vers la bonne cause :
        </p>
        <ul>
          <li>
            <CheckName id="content.pages-without-text" /> indique les pages sans aucun texte et leur
            nature : page image (numérisation, page aplatie) ou page composée uniquement de dessins
            vectoriels (texte vectorisé, schéma).
          </li>
          <li>
            <CheckName id="content.text-extraction" /> mesure la part de caractères extraits sans
            correspondance Unicode (cause n° 4).
          </li>
          <li>
            <CheckName id="fonts.type3" /> et <CheckName id="fonts.embedding" /> détaillent les
            polices susceptibles de poser problème.
          </li>
          <li>
            <CheckName id="security.permissions" /> liste les restrictions déclarées, dont la copie
            et l’extraction pour l’accessibilité (cause n° 5).
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'recapitulatif',
    title: 'Récapitulatif des symptômes',
    content: (
      <ResponsiveTable
        caption="Symptômes, causes et solutions d’un texte non sélectionnable"
        columns={[
          { key: 'symptom', label: 'Symptôme' },
          { key: 'cause', label: 'Cause probable', rowHeader: true },
          { key: 'remedy', label: 'Solution' },
        ]}
        rows={SUMMARY.map((row) => ({ id: row.cause, cells: row }))}
      />
    ),
  },
];

export default function Page() {
  return (
    <GuideLayout
      guide={guide}
      lead={
        <p>
          Impossible de sélectionner, de copier ou de rechercher un mot dans votre PDF ? Le texte
          que vous voyez n’est peut-être pas du texte pour l’ordinateur. Voici les cinq causes
          possibles, comment les distinguer et comment y remédier.
        </p>
      }
      sections={sections}
      keyPoints={[
        'Texte flou au zoom et non sélectionnable : page numérisée, à traiter par OCR.',
        'Texte net mais non sélectionnable : texte vectorisé ou page aplatie, à réexporter depuis la source.',
        'Copie incohérente : polices sans correspondance Unicode, à corriger à l’export.',
        'Copie refusée : restriction voulue par l’auteur, à lever avec son accord.',
      ]}
    />
  );
}
