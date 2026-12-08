import Link from 'next/link';
import { getGuide } from '@/content/guides';
import { CheckList } from '../_components/checks';
import { GuideLayout, guideMetadata, Note, type GuideSection } from '../_components/GuideLayout';

const guide = getGuide('accessibilite-pdf');

export const metadata = guideMetadata(guide);

const sections: GuideSection[] = [
  {
    id: 'definition',
    title: 'Ce que signifie « PDF accessible »',
    content: (
      <>
        <p>
          Un PDF est accessible lorsque chacun peut en prendre connaissance et l’utiliser, y compris
          avec un lecteur d’écran, une loupe logicielle, une plage braille, la seule navigation au
          clavier ou un outil d’aide à la lecture. Ces outils ne « voient » pas la page : ils
          s’appuient sur des informations que l’écran ne montre pas.
        </p>
        <p>
          La plus importante est la <strong>structure logique</strong>, appelée balisage : une
          arborescence qui indique, pour chaque élément de contenu, s’il s’agit d’un titre et de
          quel niveau, d’un paragraphe, d’une liste, d’un tableau, d’une illustration ou d’une note,
          et dans quel ordre le lire. Un PDF « balisé » contient cette arborescence ; un PDF non
          balisé n’a que l’apparence de son contenu.
        </p>
      </>
    ),
  },
  {
    id: 'apparence',
    title: 'Pourquoi un PDF parfait à l’écran peut être inaccessible',
    content: (
      <>
        <p>
          Deux PDF peuvent s’afficher exactement de la même façon et être restitués de manières
          totalement différentes. Sans balisage, un lecteur d’écran lit le contenu dans l’ordre où
          il a été écrit dans le fichier, qui n’est pas forcément l’ordre visuel :
        </p>
        <ul>
          <li>
            sur une page à deux colonnes, les lignes des deux colonnes peuvent être lues en
            alternance ;
          </li>
          <li>
            les titres sont lus comme du texte ordinaire : impossible de naviguer de titre en titre
            ;
          </li>
          <li>un tableau devient une suite de cellules sans lien avec leurs en-têtes ;</li>
          <li>
            une image porteuse d’information est ignorée, ou annoncée sans description utile ;
          </li>
          <li>
            un en-tête ou un numéro de page répété sur chaque page est lu à chaque fois, au milieu
            du texte.
          </li>
        </ul>
        <p>
          Pour une page numérisée sans reconnaissance de caractères, c’est pire : il n’y a aucun
          texte à lire (voir{' '}
          <Link href="/guides/savoir-si-un-pdf-est-scanne">
            comment savoir si un PDF est scanné
          </Link>
          ).
        </p>
      </>
    ),
  },
  {
    id: 'elements',
    title: 'Les éléments d’un PDF accessible',
    content: (
      <>
        <h3>Le balisage et l’ordre de lecture</h3>
        <p>
          Chaque contenu est rattaché à une balise de structure (titre, paragraphe, liste, tableau,
          figure) et l’arborescence suit l’ordre logique de lecture. Les éléments purement
          décoratifs (filets, fonds, numéros de page) sont marqués comme « artefacts » pour être
          ignorés.
        </p>
        <h3>Du vrai texte, correctement encodé</h3>
        <p>
          Le texte doit exister en tant que caractères Unicode, et non sous forme d’image ou de
          glyphes sans correspondance : sinon il ne peut être ni lu, ni agrandi proprement, ni
          recherché (voir{' '}
          <Link href="/guides/pdf-texte-non-selectionnable">
            pourquoi un PDF ne contient pas de texte sélectionnable
          </Link>
          ).
        </p>
        <h3>Des alternatives textuelles</h3>
        <p>
          Chaque image porteuse d’information dispose d’un texte alternatif qui en donne le sens (et
          non le nom du fichier). Un graphique complexe demande parfois une description plus longue
          dans le texte.
        </p>
        <h3>Une langue, un titre et des repères de navigation</h3>
        <p>
          La langue principale est déclarée pour que la synthèse vocale prononce correctement le
          texte ; un titre explicite s’affiche à l’ouverture (voir{' '}
          <Link href="/guides/verifier-metadonnees-pdf">les métadonnées d’un PDF</Link>) ; les
          documents longs proposent des signets.
        </p>
        <h3>Des tableaux, liens et formulaires explicites</h3>
        <p>
          Les tableaux ont des cellules d’en-tête associées aux données ; les liens ont un intitulé
          compréhensible hors contexte ; les champs de formulaire ont une étiquette et un ordre de
          tabulation logique.
        </p>
        <h3>Une présentation lisible</h3>
        <p>
          Le contraste du texte est suffisant (4,5:1 pour un texte courant au niveau AA) et aucune
          information ne repose sur la seule couleur.
        </p>
      </>
    ),
  },
  {
    id: 'referentiels',
    title: 'Les référentiels à connaître',
    content: (
      <>
        <ul>
          <li>
            <strong>WCAG</strong> (Web Content Accessibility Guidelines, W3C) : les règles
            d’accessibilité des contenus numériques, documents PDF compris. Le niveau AA est la
            référence habituelle.
          </li>
          <li>
            <strong>RGAA</strong> : le référentiel français, fondé sur les WCAG, qui s’impose
            notamment aux services publics. Les documents bureautiques diffusés en ligne entrent
            dans son champ.
          </li>
          <li>
            <strong>PDF/UA</strong> (ISO 14289) : la norme technique qui décrit ce qu’un fichier PDF
            doit contenir pour être universellement accessible (balisage complet, ordre de lecture,
            alternatives…).
          </li>
          <li>
            <strong>EN 301 549</strong> : la norme européenne d’exigences d’accessibilité des
            produits et services numériques, qui reprend les WCAG.
          </li>
        </ul>
        <p>
          La directive européenne sur l’accessibilité (European Accessibility Act), applicable
          depuis le 28 juin 2025, étend ces exigences à de nombreux services privés, comme le
          commerce en ligne ou les services bancaires.
        </p>
      </>
    ),
  },
  {
    id: 'niveau-1',
    title: 'Vérifier, niveau 1 : les indices techniques',
    content: (
      <>
        <p>
          Une partie des éléments décrits plus haut se vérifie automatiquement, en lisant la
          structure du fichier : présence du balisage, langue, titre affiché, texte extractible,
          présence de textes alternatifs, signets, absence de restriction bloquant les technologies
          d’assistance. Ces indices sont nécessaires, mais jamais suffisants : un balisage peut
          exister et être faux.
        </p>
        <p>PDFCheck examine ces indices dans votre navigateur, avec les contrôles suivants :</p>
        <CheckList
          ids={[
            'accessibility.tagged',
            'accessibility.language',
            'accessibility.display-title',
            'accessibility.bookmarks',
            'accessibility.alt-text',
            'content.text-extraction',
            'content.pages-without-text',
            'security.permissions',
          ]}
        />
      </>
    ),
  },
  {
    id: 'niveau-2',
    title: 'Vérifier, niveau 2 : les validateurs spécialisés',
    content: (
      <>
        <p>
          Des outils dédiés vont plus loin en confrontant le fichier aux exigences de PDF/UA et des
          WCAG :
        </p>
        <ul>
          <li>
            <strong>PAC</strong> (PDF Accessibility Checker), gratuit pour Windows, est l’un des
            validateurs les plus utilisés pour PDF/UA. Il propose aussi un aperçu de la structure
            telle qu’un lecteur d’écran la perçoit.
          </li>
          <li>
            <strong>veraPDF</strong>, validateur libre, vérifie les règles de PDF/A et de PDF/UA qui
            peuvent être testées automatiquement.
          </li>
          <li>
            <strong>Adobe Acrobat Pro</strong> intègre une vérification d’accessibilité complète,
            accompagnée d’outils de correction du balisage et de l’ordre de lecture.
          </li>
        </ul>
        <p>
          Même ces outils signalent explicitement les points qu’ils ne peuvent pas trancher : une
          partie des exigences relève du jugement humain.
        </p>
      </>
    ),
  },
  {
    id: 'niveau-3',
    title: 'Vérifier, niveau 3 : la vérification humaine',
    content: (
      <>
        <p>
          Seule une personne peut juger si le document est réellement compréhensible et utilisable :
        </p>
        <ul>
          <li>
            l’<strong>ordre de lecture</strong> suit-il l’ordre logique (colonnes, encadrés, notes)
            ?
          </li>
          <li>
            les <strong>textes alternatifs</strong> décrivent-ils utilement les images, et les
            images décoratives sont-elles ignorées ?
          </li>
          <li>
            les <strong>titres</strong> forment-ils une hiérarchie cohérente, sans niveau sauté ?
          </li>
          <li>
            les <strong>tableaux</strong> ont-ils des cellules d’en-tête correctement associées aux
            données ?
          </li>
          <li>
            les <strong>liens</strong> ont-ils un intitulé explicite hors contexte ?
          </li>
          <li>
            le <strong>contraste</strong> est-il suffisant, et l’information ne repose-t-elle jamais
            sur la seule couleur ?
          </li>
          <li>
            les <strong>formulaires</strong> ont-ils des champs étiquetés, dans un ordre de
            tabulation logique ?
          </li>
        </ul>
        <p>
          Le test le plus parlant reste l’écoute du document avec un lecteur d’écran : NVDA
          (gratuit, Windows) ou VoiceOver (intégré à macOS et iOS).
        </p>
      </>
    ),
  },
  {
    id: 'corriger',
    title: 'Corriger à la source',
    content: (
      <>
        <p>
          Rendre accessible un PDF après coup est long et coûteux. Il est bien plus efficace de
          préparer le document source :
        </p>
        <ul>
          <li>
            utiliser les styles de titres du traitement de texte plutôt qu’une mise en forme
            manuelle ;
          </li>
          <li>renseigner le texte alternatif de chaque image porteuse d’information ;</li>
          <li>
            définir la ligne d’en-tête des tableaux et éviter les cellules fusionnées complexes ;
          </li>
          <li>renseigner le titre et la langue du document ;</li>
          <li>
            exporter en <strong>PDF balisé</strong> : option « Balises de structure de document pour
            l’accessibilité » dans Microsoft Word, « PDF balisé » et « Accessibilité universelle
            (PDF/UA) » dans LibreOffice.
          </li>
        </ul>
        <p>
          Les vérificateurs intégrés à Word et à LibreOffice signalent une partie des problèmes
          avant même l’export.
        </p>
      </>
    ),
  },
  {
    id: 'limites',
    title: 'Ce qu’un outil automatique ne peut pas garantir',
    content: (
      <>
        <p>
          PDFCheck relève des <strong>indices techniques</strong> : présence du balisage, de la
          langue, du titre, des signets, de textes alternatifs, d’un texte extractible. Il ne juge
          pas l’ordre de lecture, la pertinence des alternatives, la structure des tableaux ni les
          contrastes.
        </p>
        <Note title="Aucune attestation de conformité">
          <p>
            Un document sans avertissement dans PDFCheck n’est pas pour autant conforme aux WCAG, au
            RGAA ou à PDF/UA. La conformité s’établit par un audit, avec des outils dédiés et une
            vérification humaine.
          </p>
        </Note>
        <p>
          PDFCheck reste utile comme premier filtre, rapide et confidentiel : déposez un document
          sur <Link href="/analyser-un-pdf-en-ligne">la page d’analyse</Link> pour repérer en
          quelques secondes les prérequis manquants, avant un audit approfondi. Les autres critères
          de qualité technique (polices, images, structure) sont détaillés dans le guide{' '}
          <Link href="/guides/verifier-qualite-pdf">vérifier la qualité d’un PDF</Link>.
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
          Un PDF accessible peut être lu avec un lecteur d’écran, agrandi sans perte et parcouru au
          clavier. Cela repose sur des informations invisibles à l’écran. Ce guide explique ce qui
          rend un PDF accessible, puis comment le vérifier, des indices techniques à la vérification
          humaine.
        </p>
      }
      sections={sections}
      keyPoints={[
        'Un PDF accessible contient une structure logique (balisage) qui décrit titres, listes, tableaux, images et ordre de lecture.',
        'Un PDF peut être parfait à l’écran et inaccessible : sans balisage, la lecture vocale suit l’ordre interne du fichier.',
        'Les WCAG et le RGAA fixent les exigences ; PDF/UA décrit leur traduction technique dans un fichier PDF.',
        'Balisage, langue, titre et texte extractible se vérifient automatiquement ; ordre de lecture, alternatives, tableaux et contrastes demandent une vérification humaine.',
      ]}
    />
  );
}
