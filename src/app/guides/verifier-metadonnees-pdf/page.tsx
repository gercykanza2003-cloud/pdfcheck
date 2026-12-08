import Link from 'next/link';
import { getGuide } from '@/content/guides';
import { CheckList, CheckName } from '../_components/checks';
import {
  Command,
  GuideLayout,
  Note,
  type GuideSection,
  guideMetadata,
} from '../_components/GuideLayout';

const guide = getGuide('verifier-metadonnees-pdf');

export const metadata = guideMetadata(guide);

const sections: GuideSection[] = [
  {
    id: 'definition',
    title: 'Que sont les métadonnées d’un PDF ?',
    content: (
      <>
        <p>
          Les métadonnées décrivent le document sans faire partie de son contenu visible : titre,
          auteur, sujet, mots-clés, logiciel de création, dates de création et de modification. Un
          PDF peut les enregistrer à deux endroits :
        </p>
        <ul>
          <li>
            le <strong>dictionnaire d’informations</strong>, la forme historique : des champs
            simples (Title, Author, Subject, Keywords, Creator, Producer, CreationDate, ModDate) ;
          </li>
          <li>
            le flux de <strong>métadonnées XMP</strong>, un bloc XML normalisé, plus riche, qui peut
            aussi contenir la langue, des droits d’usage ou un historique des modifications.
          </li>
        </ul>
        <p>
          La norme PDF 2.0 privilégie XMP, mais la plupart des logiciels lisent encore les deux :
          l’idéal est qu’ils soient présents et <strong>cohérents</strong>. La{' '}
          <strong>langue</strong> principale du document, elle, est déclarée à part, dans le
          catalogue du PDF (entrée <code>/Lang</code>).
        </p>
      </>
    ),
  },
  {
    id: 'enjeux',
    title: 'Pourquoi elles comptent',
    content: (
      <>
        <ul>
          <li>
            <strong>Identification</strong> : le titre peut s’afficher dans la barre de titre du
            lecteur à la place du nom de fichier, et être repris par les moteurs de recherche ou les
            outils de gestion documentaire.
          </li>
          <li>
            <strong>Accessibilité</strong> : un titre explicite, affiché à l’ouverture, et une
            langue déclarée sont attendus par les WCAG (techniques PDF18 et PDF16). Sans langue, un
            lecteur d’écran risque de lire le texte avec une mauvaise prononciation (voir{' '}
            <Link href="/guides/accessibilite-pdf">l’accessibilité d’un PDF</Link>).
          </li>
          <li>
            <strong>Classement et recherche</strong> : sujet et mots-clés facilitent l’indexation
            dans une GED ou un intranet.
          </li>
          <li>
            <strong>Confidentialité</strong> : le champ auteur reprend souvent le nom du compte
            utilisateur de l’ordinateur, les champs « Application » et « Producteur » révèlent les
            logiciels utilisés, et l’historique XMP peut garder la trace d’anciens titres ou
            d’étapes de travail.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'consulter',
    title: 'Comment consulter les métadonnées',
    content: (
      <>
        <h3>Dans un lecteur PDF</h3>
        <ul>
          <li>
            <strong>Adobe Acrobat Reader</strong> : <em>Fichier › Propriétés</em> (<kbd>Ctrl</kbd> +{' '}
            <kbd>D</kbd>), onglet « Description ».
          </li>
          <li>
            <strong>Firefox</strong> : menu des outils du lecteur PDF intégré, « Propriétés du
            document ».
          </li>
          <li>
            <strong>Aperçu (macOS)</strong> : <em>Outils › Afficher l’inspecteur</em> (<kbd>⌘</kbd>{' '}
            + <kbd>I</kbd>).
          </li>
        </ul>
        <h3>En ligne de commande</h3>
        <p>
          <code>pdfinfo</code> (outils Poppler) affiche le dictionnaire d’informations ; l’option{' '}
          <code>-meta</code> affiche le XMP. <code>exiftool</code> liste l’ensemble des métadonnées,
          regroupées par origine :
        </p>
        <Command>
          {'pdfinfo document.pdf\npdfinfo -meta document.pdf\nexiftool -a -G1 document.pdf'}
        </Command>
        <h3>Avec PDFCheck</h3>
        <p>
          Sur <Link href="/analyser-un-pdf-en-ligne">la page d’analyse</Link>, le rapport affiche
          titre, auteur, langue, logiciels et dates, et vérifie les points suivants :
        </p>
        <CheckList
          ids={[
            'metadata.presence',
            'metadata.title',
            'metadata.author',
            'metadata.subject-keywords',
            'metadata.dates',
            'metadata.xmp',
            'accessibility.language',
            'accessibility.display-title',
          ]}
        />
      </>
    ),
  },
  {
    id: 'corriger',
    title: 'Comment les corriger',
    content: (
      <>
        <p>
          Le plus fiable est de corriger <strong>à la source</strong>, avant l’export, pour que
          chaque nouvelle version du PDF hérite des bonnes valeurs.
        </p>
        <ul>
          <li>
            <strong>Microsoft Word</strong> : <em>Fichier › Informations</em>, puis renseignez le
            titre et les autres propriétés. À l’enregistrement en PDF, vérifiez dans les options que
            les propriétés du document sont incluses.
          </li>
          <li>
            <strong>LibreOffice</strong> : <em>Fichier › Propriétés › Description</em> (titre,
            sujet, mots-clés). Dans les options d’export PDF, l’onglet « Interface utilisateur »
            permet d’afficher le titre du document à l’ouverture.
          </li>
          <li>
            <strong>Adobe Acrobat Pro</strong> : <em>Fichier › Propriétés</em>, onglet « Description
            » pour modifier les champs, onglet « Affichage initial » pour afficher le titre du
            document plutôt que le nom du fichier.
          </li>
        </ul>
        <p>Pour un PDF déjà produit, exiftool permet de modifier un champ :</p>
        <Command>exiftool -Title=&quot;Rapport annuel 2026&quot; document.pdf</Command>
        <Note title="Une modification n’efface pas toujours l’ancienne valeur">
          <p>
            exiftool, comme de nombreux logiciels, ajoute les modifications à la fin du fichier
            (mise à jour incrémentale) : les anciennes valeurs restent présentes et récupérables.
            Pour les supprimer réellement, réenregistrez le document entièrement, par exemple avec
            qpdf :
          </p>
          <Command>qpdf document.pdf document-propre.pdf</Command>
          <p>
            PDFCheck signale les fichiers qui contiennent plusieurs révisions avec le contrôle{' '}
            <CheckName id="structure.incremental-updates" />.
          </p>
        </Note>
      </>
    ),
  },
  {
    id: 'avant-diffusion',
    title: 'Avant de diffuser un document',
    content: (
      <>
        <p>Une vérification rapide évite la plupart des mauvaises surprises :</p>
        <ol>
          <li>Le titre décrit-il le document (et non « Document1 » ou le nom d’un modèle) ?</li>
          <li>
            L’auteur est-il celui que vous souhaitez afficher : une personne, un service,
            l’organisation ?
          </li>
          <li>La langue principale est-elle déclarée et correcte ?</li>
          <li>Les dates sont-elles plausibles (pas de modification antérieure à la création) ?</li>
          <li>
            Le fichier contient-il des révisions antérieures, des pièces jointes ou des commentaires
            oubliés ?
          </li>
        </ol>
        <p>
          Acrobat Pro propose une fonction de suppression des informations masquées, qui retire
          métadonnées, pièces jointes et contenus cachés en une opération. Les métadonnées ne sont
          qu’un des aspects à contrôler : polices, images et poids font l’objet de la{' '}
          <Link href="/guides/verifier-qualite-pdf#checklist">checklist qualité d’un PDF</Link>.
        </p>
      </>
    ),
  },
];

export default function Page() {
  return (
    <GuideLayout
      guide={guide}
      lead={
        <p>
          Titre, auteur, langue, logiciels, dates : un PDF transporte des informations invisibles à
          l’écran mais lues par les lecteurs PDF, les moteurs de recherche et les technologies
          d’assistance. Voici comment les consulter, les corriger et éviter qu’elles n’en disent
          plus que prévu.
        </p>
      }
      sections={sections}
      keyPoints={[
        'Les métadonnées vivent à deux endroits, le dictionnaire d’informations et le XMP : gardez-les cohérents.',
        'Un titre explicite, affiché à l’ouverture, et une langue déclarée améliorent l’accessibilité.',
        'Corrigez à la source, avant l’export, plutôt que dans chaque PDF produit.',
        'Avant diffusion, vérifiez l’auteur et supprimez les révisions anciennes qui conservent d’anciennes valeurs.',
      ]}
    />
  );
}
