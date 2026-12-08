import Link from 'next/link';
import { getGuide } from '@/content/guides';
import { CheckName } from '../_components/checks';
import {
  Command,
  GuideLayout,
  Note,
  type GuideSection,
  guideMetadata,
} from '../_components/GuideLayout';

const guide = getGuide('savoir-si-un-pdf-est-scanne');

export const metadata = guideMetadata(guide);

const sections: GuideSection[] = [
  {
    id: 'difference',
    title: 'PDF numérisé ou PDF « natif » : ce qui change',
    content: (
      <>
        <p>
          Un PDF <strong>natif</strong> est produit par un logiciel (traitement de texte, tableur,
          logiciel de mise en page) : chaque lettre y est enregistrée comme un caractère, associé à
          une police. Le texte peut être sélectionné, recherché, copié et lu à voix haute.
        </p>
        <p>
          Un PDF <strong>numérisé</strong> provient d’un scanner, d’un copieur ou d’une application
          de numérisation sur smartphone : chaque page est une <strong>photographie</strong> du
          papier. Ce que vous lisez à l’écran n’est qu’un ensemble de pixels ; pour l’ordinateur, la
          page ne contient aucun mot.
        </p>
        <p>
          Entre les deux existe le PDF numérisé <strong>avec reconnaissance de caractères</strong>{' '}
          (OCR), souvent appelé « PDF recherchable » : l’image de la page est conservée et une
          couche de texte invisible, produite par l’OCR, est placée par-dessus.
        </p>
        <Note title="Un PDF numérisé n’est pas un fichier défectueux">
          <p>
            C’est un PDF parfaitement valide. Il pose seulement des limites d’usage : pas de
            recherche, pas de copier-coller, et un contenu inaccessible aux lecteurs d’écran tant
            qu’aucune OCR n’a été appliquée.
          </p>
        </Note>
      </>
    ),
  },
  {
    id: 'tests',
    title: 'Les tests rapides, sans outil particulier',
    content: (
      <>
        <h3>1. Essayer de sélectionner du texte</h3>
        <p>
          Avec l’outil de sélection de votre lecteur PDF, faites glisser le pointeur sur une phrase.
          Si les mots se surlignent un à un, le texte existe. Si un rectangle se dessine sur toute
          la zone, ou si rien ne se passe, la page est très probablement une image.
        </p>
        <h3>2. Rechercher un mot visible</h3>
        <p>
          Lancez la recherche (<kbd>Ctrl</kbd> + <kbd>F</kbd>, ou <kbd>⌘</kbd> + <kbd>F</kbd> sur
          Mac) sur un mot que vous voyez à l’écran. Aucun résultat signifie qu’il n’existe pas de
          texte exploitable à cet endroit.
        </p>
        <h3>3. Zoomer fortement</h3>
        <p>
          À 400 % ou plus, un texte natif reste parfaitement net, car il est dessiné à partir de
          contours vectoriels. Un texte numérisé devient flou ou crénelé et laisse apparaître les
          pixels.
        </p>
        <h3>4. Observer les indices visuels</h3>
        <p>
          Page légèrement inclinée, ombre sur un bord, grain du papier, traces de pliure, tampon ou
          signature manuscrite : autant de signes d’un document passé au scanner.
        </p>
        <h3>5. Consulter les propriétés du document</h3>
        <p>
          Dans votre lecteur PDF (souvent <em>Fichier › Propriétés</em>), les champs « Application »
          et « Producteur » indiquent le logiciel d’origine. Le nom d’un scanner, d’un copieur ou
          d’une application de numérisation est un indice fort, sans être une preuve : ces champs
          peuvent être absents ou modifiés.
        </p>
        <p>
          Le poids du fichier donne une indication complémentaire : une page numérisée pèse en
          général bien plus qu’une page de texte natif, mais la compression rend ce critère peu
          fiable à lui seul.
        </p>
      </>
    ),
  },
  {
    id: 'ocr',
    title: 'Le cas des PDF numérisés déjà passés à l’OCR',
    content: (
      <>
        <p>
          Si la sélection fonctionne mais que le surlignage ne coïncide pas exactement avec les
          lettres, ou que le texte copié contient des erreurs (« l » à la place de « 1 », mots
          coupés, caractères parasites), vous êtes probablement face à un PDF numérisé auquel une
          OCR a été appliquée.
        </p>
        <p>
          Le texte y est bien présent, mais sa qualité dépend de la numérisation d’origine :
          résolution, contraste, inclinaison, langue configurée pour la reconnaissance. Collez un
          passage dans un éditeur de texte pour juger de sa fidélité.
        </p>
      </>
    ),
  },
  {
    id: 'pdfcheck',
    title: 'Vérifier avec PDFCheck',
    content: (
      <>
        <p>
          Déposez le document sur <Link href="/analyser-un-pdf-en-ligne">la page d’analyse</Link> :
          il est examiné dans votre navigateur, sans être envoyé. Plusieurs contrôles répondent à la
          question :
        </p>
        <ul>
          <li>
            <CheckName id="content.pages-without-text" /> liste les pages qui ne contiennent aucun
            texte extractible et précise leur nature (page image, page de dessins vectoriels, page
            blanche). Quand toutes les pages sont des images, le rapport indique que le document est
            probablement numérisé.
          </li>
          <li>
            <CheckName id="content.text-extraction" /> compte les mots extraits et la part de
            caractères sans correspondance Unicode, utile pour repérer une couche de texte
            inexploitable.
          </li>
          <li>
            <CheckName id="images.resolution" /> calcule la résolution effective des images à leur
            taille d’affichage : une numérisation sous 150 ppp donnera de mauvais résultats à
            l’impression comme à l’OCR (calcul détaillé dans le guide{' '}
            <Link href="/guides/verifier-qualite-pdf">vérifier la qualité d’un PDF</Link>).
          </li>
        </ul>
        <p>
          Une page sans texte isolée (couverture, illustration, page blanche volontaire) est
          présentée comme une simple information, pas comme une anomalie. PDFCheck ne réalise pas
          d’OCR et n’évalue pas la qualité d’une couche de texte issue d’une OCR.
        </p>
      </>
    ),
  },
  {
    id: 'rendre-exploitable',
    title: 'Rendre un PDF numérisé exploitable',
    content: (
      <>
        <p>
          La solution est la <strong>reconnaissance optique de caractères</strong>. Plusieurs
          options existent :
        </p>
        <ul>
          <li>
            <strong>À la numérisation</strong> : la plupart des scanners et copieurs récents
            proposent un format « PDF recherchable » ou « PDF avec OCR ». C’est la solution la plus
            simple pour les futurs documents.
          </li>
          <li>
            <strong>Avec un logiciel PDF</strong> : Adobe Acrobat Pro, par exemple, dispose d’une
            fonction de reconnaissance de texte sur les documents numérisés.
          </li>
          <li>
            <strong>Avec un outil libre</strong> : OCRmyPDF, en ligne de commande, ajoute une couche
            de texte à un PDF existant grâce au moteur Tesseract. Pour un document en français :
          </li>
        </ul>
        <Command>ocrmypdf --language fra --deskew numerisation.pdf numerisation-ocr.pdf</Command>
        <p>
          Pour de bons résultats, numérisez à 300 ppp, pages droites et bien contrastées, et
          indiquez la bonne langue au moteur d’OCR. Relisez ensuite un échantillon du texte reconnu.
        </p>
        <Note title="Documents confidentiels">
          <p>
            Les services d’OCR « en ligne » téléversent généralement vos fichiers sur leurs
            serveurs. Pour un contrat, un bulletin de paie ou un dossier médical, préférez un outil
            qui fonctionne sur votre poste.
          </p>
        </Note>
        <p>
          L’OCR rend le texte cherchable et copiable, mais ne suffit pas à rendre un document
          accessible : titres, ordre de lecture et textes alternatifs restent à définir. Voir{' '}
          <Link href="/guides/accessibilite-pdf">ce qui rend un PDF accessible</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'faux-positifs',
    title: 'Quand un PDF ressemble à un scan sans en être un',
    content: (
      <>
        <p>Certains PDF natifs présentent les mêmes symptômes, sans être des numérisations :</p>
        <ul>
          <li>
            <strong>Texte vectorisé</strong> : les lettres ont été converties en formes géométriques
            (option « vectoriser le texte » ou « créer les contours » des logiciels de PAO). Le
            texte reste net au zoom, mais ne se sélectionne pas.
          </li>
          <li>
            <strong>Page exportée en image</strong> : diapositives enregistrées comme images,
            impression « en tant qu’image », certains outils de compression qui transforment chaque
            page en photo.
          </li>
        </ul>
        <p>
          Dans ces cas, la bonne solution n’est pas l’OCR mais un nouvel export depuis le fichier
          source. Le guide{' '}
          <Link href="/guides/pdf-texte-non-selectionnable">
            pourquoi mon PDF ne contient-il pas de texte sélectionnable ?
          </Link>{' '}
          détaille ces causes.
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
          Un PDF issu d’un scanner ressemble à n’importe quel document, mais ses pages sont des
          images : le texte n’y existe pas en tant que texte. Quelques vérifications suffisent pour
          le savoir, et pour choisir la bonne solution.
        </p>
      }
      sections={sections}
      keyPoints={[
        'Un texte qu’on ne peut ni sélectionner ni rechercher, et qui devient flou au zoom, signale une page numérisée.',
        'Un PDF numérisé est valide : il lui manque seulement une couche de texte.',
        'L’OCR rend le texte exploitable ; à faire de préférence sur votre poste pour les documents confidentiels.',
        'Un texte vectorisé ou une page exportée en image produisent les mêmes symptômes : réexportez depuis la source.',
      ]}
    />
  );
}
