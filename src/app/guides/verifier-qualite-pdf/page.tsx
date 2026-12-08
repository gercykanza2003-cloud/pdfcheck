import Link from 'next/link';
import { ResponsiveTable } from '@/components/ui/ResponsiveTable';
import { getGuide } from '@/content/guides';
import { CATEGORIES } from '@/lib/analysis/catalog';
import { CHECKS } from '@/lib/analysis/checks/registry';
import { IMAGE_PPI } from '@/lib/analysis/constants';
import { CheckName } from '../_components/checks';
import {
  Command,
  GuideLayout,
  guideMetadata,
  Note,
  type GuideSection,
} from '../_components/GuideLayout';

const guide = getGuide('verifier-qualite-pdf');

export const metadata = guideMetadata(guide);

const USAGES: ReadonlyArray<{ usage: string; priorities: string; specialist: string }> = [
  {
    usage: 'Impression professionnelle',
    priorities:
      'Polices incorporées, images à 300 ppp à la taille imprimée, formats de page homogènes, couleurs et fonds perdus conformes au cahier des charges de l’imprimeur',
    specialist: 'Contrôle en amont (preflight) selon une norme PDF/X',
  },
  {
    usage: 'Diffusion à l’écran, par e-mail ou sur un site',
    priorities:
      'Poids raisonnable, texte extractible, titre et langue, liens valides, pas de contenu actif',
    specialist: 'Aucun en particulier',
  },
  {
    usage: 'Archivage à long terme',
    priorities:
      'Structure saine, polices incorporées, aucune dépendance externe ni contenu actif, métadonnées renseignées',
    specialist: 'Validation PDF/A (par exemple avec veraPDF)',
  },
  {
    usage: 'Accessibilité',
    priorities: 'Balisage, ordre de lecture, langue, titre, textes alternatifs, texte réel',
    specialist: 'PAC, puis vérification humaine',
  },
];

const sections: GuideSection[] = [
  {
    id: 'usage',
    title: 'La qualité d’un PDF dépend de son usage',
    content: (
      <>
        <p>
          Un PDF peut s’afficher parfaitement sur votre écran et poser problème chez l’imprimeur,
          dans un outil d’archivage ou pour un lecteur d’écran. Il n’existe donc pas une seule
          définition de la qualité : commencez par identifier l’usage du document, puis contrôlez
          les critères qui comptent pour lui.
        </p>
        <ResponsiveTable
          caption="Critères de qualité prioritaires selon l’usage du PDF"
          columns={[
            { key: 'usage', label: 'Usage', rowHeader: true },
            { key: 'priorities', label: 'Ce qui compte d’abord' },
            { key: 'specialist', label: 'Contrôle spécialisé' },
          ]}
          rows={USAGES.map((row) => ({ id: row.usage, cells: row }))}
        />
      </>
    ),
  },
  {
    id: 'structure',
    title: '1. Une structure de fichier saine',
    content: (
      <>
        <p>
          Un PDF est un fichier structuré : un en-tête (<code>%PDF-1.7</code>, par exemple), des
          objets, une table qui indique où trouver chacun d’eux, et un marqueur de fin{' '}
          <code>%%EOF</code>. Si un outil a mal écrit cette table ou si le fichier a été tronqué,
          certains lecteurs le réparent sans rien dire, d’autres refusent de l’ouvrir : le même
          fichier « fonctionne » chez vous et pas chez votre destinataire.
        </p>
        <p>
          Les mises à jour incrémentales méritent aussi l’attention : chaque enregistrement ajouté à
          la fin du fichier l’alourdit et conserve les versions précédentes de son contenu.
        </p>
        <p>
          En ligne de commande, <code>qpdf</code> vérifie la structure sans modifier le fichier :
        </p>
        <Command>qpdf --check document.pdf</Command>
        <p>
          Quand un PDF refuse purement et simplement de s’ouvrir, suivez plutôt le guide{' '}
          <Link href="/guides/pdf-ne-s-ouvre-pas">pourquoi mon PDF ne s’ouvre-t-il pas ?</Link>
        </p>
      </>
    ),
  },
  {
    id: 'polices',
    title: '2. Des polices incorporées',
    content: (
      <>
        <p>
          Une police non incorporée est remplacée par une police proche sur l’appareil qui affiche
          le document : retours à la ligne décalés, espacements modifiés, caractères spéciaux
          manquants. Les 14 polices standard du format PDF (Helvetica, Times, Courier…) sont souvent
          laissées non incorporées ; le rendu reste généralement correct à l’écran, mais
          l’impression professionnelle et l’archivage exigent l’incorporation.
        </p>
        <p>
          Les polices de type 3, construites à partir de dessins ou d’images, s’affichent parfois
          mal à l’agrandissement et donnent souvent un texte inexploitable au copier-coller.
        </p>
        <p>
          Pour vérifier : <em>Fichier › Propriétés › Polices</em> dans Acrobat Reader (chaque police
          doit porter la mention « incorporée »), ou la commande <code>pdffonts</code> des outils
          Poppler, dont la colonne <code>emb</code> indique l’incorporation :
        </p>
        <Command>pdffonts document.pdf</Command>
      </>
    ),
  },
  {
    id: 'images',
    title: '3. Des images assez définies, sans excès',
    content: (
      <>
        <p>
          Ce qui compte n’est pas la taille de l’image en pixels, mais sa{' '}
          <strong>résolution effective</strong> : le nombre de pixels par pouce à la taille où elle
          est affichée dans la page (1 pouce = 2,54 cm).
        </p>
        <h3>Exemple de calcul</h3>
        <ul>
          <li>
            une photo de 1 200 pixels de large placée sur 10 cm : 10 ÷ 2,54 = 3,94 pouces, soit 1
            200 ÷ 3,94 ≈ 305 ppp ;
          </li>
          <li>la même photo agrandie à 20 cm de large : 1 200 ÷ 7,87 ≈ 152 ppp ;</li>
          <li>pour obtenir 300 ppp sur 15 cm de large, il faut 15 ÷ 2,54 × 300 ≈ 1 772 pixels.</li>
        </ul>
        <p>
          Comptez 300 ppp pour une impression soignée et {IMAGE_PPI.low} ppp au minimum pour un
          usage bureautique. À l’inverse, au-delà de {IMAGE_PPI.excessive} ppp, une image alourdit
          le fichier sans gain visible : rééchantillonnez-la à l’export.
        </p>
      </>
    ),
  },
  {
    id: 'pages',
    title: '4. Des pages cohérentes',
    content: (
      <p>
        Un document qui mélange formats (A4 et US Letter, par exemple), orientations ou pages
        pivotées s’imprime mal : mises à l’échelle automatiques, marges inattendues, changements de
        bac. Ces mélanges sont parfois voulus (un tableau en paysage) ; vérifiez qu’ils le sont.
      </p>
    ),
  },
  {
    id: 'poids',
    title: '5. Un poids adapté à la diffusion',
    content: (
      <>
        <p>
          Beaucoup de messageries limitent les pièces jointes autour de 20 à 25 Mo, et un fichier
          lourd se télécharge lentement sur mobile. Les causes habituelles d’un PDF trop lourd :
        </p>
        <ul>
          <li>des images non compressées ou à une résolution très supérieure au besoin ;</li>
          <li>des polices incorporées en entier plutôt qu’en sous-ensemble ;</li>
          <li>
            des mises à jour incrémentales successives qui conservent les anciennes versions ;
          </li>
          <li>des pièces jointes ou des ressources dupliquées.</li>
        </ul>
        <p>
          Pour un PDF publié sur un site, l’option « affichage web rapide » (linéarisation) permet
          d’afficher la première page avant la fin du téléchargement.
        </p>
      </>
    ),
  },
  {
    id: 'contenu',
    title: '6. Un contenu exploitable',
    content: (
      <>
        <p>Au-delà de l’aspect visuel, un PDF de qualité reste utilisable :</p>
        <ul>
          <li>
            le <strong>texte se sélectionne et se recherche</strong> : si ce n’est pas le cas, voir{' '}
            <Link href="/guides/pdf-texte-non-selectionnable">
              pourquoi mon PDF ne contient pas de texte sélectionnable
            </Link>{' '}
            et{' '}
            <Link href="/guides/savoir-si-un-pdf-est-scanne">
              comment savoir si un PDF est scanné
            </Link>{' '}
            ;
          </li>
          <li>
            les <strong>métadonnées</strong> (titre, auteur, langue) sont renseignées et ne
            divulguent rien d’inattendu : voir{' '}
            <Link href="/guides/verifier-metadonnees-pdf">vérifier les métadonnées d’un PDF</Link> ;
          </li>
          <li>
            les <strong>liens</strong> mènent à des adresses valides et aucun ne lance de script ;
          </li>
          <li>
            aucun <strong>contenu actif</strong> inutile (JavaScript, lancement d’application, pièce
            jointe) ne déclenche les filtres de sécurité des messageries ;
          </li>
          <li>
            le document est <strong>accessible</strong> s’il est diffusé largement : voir{' '}
            <Link href="/guides/accessibilite-pdf">l’accessibilité d’un PDF</Link>.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'checklist',
    title: 'La checklist avant envoi',
    content: (
      <ol>
        <li>
          Le fichier s’ouvre dans au moins deux lecteurs différents (navigateur et lecteur PDF).
        </li>
        <li>Toutes les polices sont incorporées.</li>
        <li>
          Les images atteignent 300 ppp pour l’impression, {IMAGE_PPI.low} ppp au minimum sinon.
        </li>
        <li>Les formats et orientations de pages sont ceux voulus.</li>
        <li>Le poids est compatible avec le mode d’envoi prévu.</li>
        <li>Le texte se sélectionne et se recherche.</li>
        <li>Le titre, l’auteur et la langue sont corrects.</li>
        <li>Les liens fonctionnent ; aucun JavaScript ni pièce jointe inutile.</li>
        <li>Pour une diffusion publique : le document est balisé.</li>
        <li>Pour l’impression ou l’archivage : le contrôle spécialisé (PDF/X, PDF/A) est passé.</li>
      </ol>
    ),
  },
  {
    id: 'pdfcheck',
    title: 'Contrôler un PDF en une fois avec PDFCheck',
    content: (
      <>
        <p>
          PDFCheck réalise {CHECKS.length} contrôles techniques répartis en {CATEGORIES.length}{' '}
          domaines, dans votre navigateur, sans envoyer le fichier. Pour les critères de ce guide :
        </p>
        <ul>
          <li>
            structure : <CheckName id="structure.format" />,{' '}
            <CheckName id="structure.cross-reference" />, <CheckName id="structure.end-of-file" />,{' '}
            <CheckName id="structure.incremental-updates" /> ;
          </li>
          <li>
            polices : <CheckName id="fonts.embedding" />, <CheckName id="fonts.type3" /> ;
          </li>
          <li>
            images : <CheckName id="images.resolution" />, <CheckName id="images.oversized" /> ;
          </li>
          <li>
            pages : <CheckName id="pages.sizes" />, <CheckName id="pages.orientation" />,{' '}
            <CheckName id="pages.rotation" /> ;
          </li>
          <li>
            poids : <CheckName id="optimization.file-size" />,{' '}
            <CheckName id="optimization.weight-per-page" />,{' '}
            <CheckName id="optimization.linearization" />.
          </li>
        </ul>
        <Note title="Ce que PDFCheck ne remplace pas">
          <p>
            PDFCheck ne contrôle ni les couleurs (CMJN, profils ICC), ni les fonds perdus, ni la
            conformité aux normes PDF/X ou PDF/A : pour une impression professionnelle ou un
            archivage réglementé, complétez par un contrôle en amont et une validation dédiée.
          </p>
        </Note>
        <p>
          Pour lancer le contrôle, rendez-vous sur{' '}
          <Link href="/analyser-un-pdf-en-ligne">la page d’analyse en ligne</Link>.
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
          Un PDF peut sembler impeccable à l’écran et poser problème à l’impression, à l’archivage
          ou à la lecture vocale. Voici les critères techniques qui font un PDF fiable, comment les
          mesurer, et une checklist à appliquer avant chaque envoi.
        </p>
      }
      sections={sections}
      keyPoints={[
        'La qualité dépend de l’usage : impression, diffusion à l’écran, archivage et accessibilité n’ont pas les mêmes priorités.',
        'Une structure saine et des polices incorporées garantissent un affichage identique chez tous les destinataires.',
        'La résolution utile d’une image se calcule à sa taille d’affichage : pixels ÷ pouces.',
        'Pour l’impression ou l’archivage réglementé, un contrôle PDF/X ou PDF/A reste indispensable.',
      ]}
    />
  );
}
