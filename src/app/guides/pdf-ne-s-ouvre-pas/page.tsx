import Link from 'next/link';
import { ResponsiveTable } from '@/components/ui/ResponsiveTable';
import { getGuide } from '@/content/guides';
import { CheckName } from '../_components/checks';
import {
  Command,
  GuideLayout,
  guideMetadata,
  Note,
  type GuideSection,
} from '../_components/GuideLayout';

const guide = getGuide('pdf-ne-s-ouvre-pas');

export const metadata = guideMetadata(guide);

const SYMPTOMS: ReadonlyArray<{ symptom: string; cause: string; anchor: string }> = [
  {
    symptom: 'Message « fichier endommagé » ou « format non pris en charge » dès l’ouverture',
    cause: 'Fichier incomplet, faux PDF ou structure abîmée',
    anchor: '#fichier-incomplet',
  },
  {
    symptom: 'Le fichier pèse 0 Ko, ou bien moins que prévu',
    cause: 'Téléchargement ou transfert interrompu',
    anchor: '#fichier-incomplet',
  },
  {
    symptom: 'Une fenêtre demande un mot de passe',
    cause: 'Protection à l’ouverture',
    anchor: '#mot-de-passe',
  },
  {
    symptom: 'Une page « Please wait… » à la place du document',
    cause: 'Formulaire XFA',
    anchor: '#formulaire-xfa',
  },
  {
    symptom: 'Le PDF s’ouvre sur un autre appareil ou dans un autre lecteur',
    cause: 'Lecteur, réglages ou appareil',
    anchor: '#lecteur',
  },
  {
    symptom: 'Une pièce jointe « winmail.dat » au lieu du PDF',
    cause: 'Message envoyé au format Outlook',
    anchor: '#messagerie',
  },
];

const sections: GuideSection[] = [
  {
    id: 'symptome',
    title: 'Partir du symptôme',
    content: (
      <>
        <p>
          Le message affiché, ou son absence, oriente vers la cause. Repérez votre situation, puis
          rendez-vous à la section correspondante.
        </p>
        <ResponsiveTable
          caption="Symptômes d’un PDF qui ne s’ouvre pas et causes probables"
          columns={[
            { key: 'symptom', label: 'Symptôme' },
            { key: 'cause', label: 'Cause probable', rowHeader: true },
          ]}
          rows={SYMPTOMS.map((row) => ({
            id: row.symptom,
            cells: { symptom: row.symptom, cause: <a href={row.anchor}>{row.cause}</a> },
          }))}
        />
      </>
    ),
  },
  {
    id: 'fichier-incomplet',
    title: 'Le fichier est incomplet',
    content: (
      <>
        <p>
          C’est la cause la plus fréquente : téléchargement interrompu, pièce jointe mal récupérée,
          copie arrêtée en cours de route. Le fichier existe, mais sa fin manque, et c’est
          précisément à la fin qu’un PDF range la table qui permet de lire son contenu.
        </p>
        <ul>
          <li>comparez sa taille avec celle annoncée par l’expéditeur ou le site ;</li>
          <li>téléchargez-le de nouveau, ou demandez un nouvel envoi ;</li>
          <li>
            s’il provient d’un dossier synchronisé (OneDrive, iCloud Drive, Google Drive), vérifiez
            qu’il est bien téléchargé sur l’appareil et pas seulement disponible en ligne.
          </li>
        </ul>
        <p>
          Un PDF complet se termine par le marqueur <code>%%EOF</code> : PDFCheck le vérifie avec le
          contrôle <CheckName id="structure.end-of-file" /> et signale un fichier probablement
          tronqué.
        </p>
      </>
    ),
  },
  {
    id: 'faux-pdf',
    title: 'Ce n’est pas vraiment un PDF',
    content: (
      <>
        <p>
          Un fichier peut porter l’extension <code>.pdf</code> sans en être un. Cas typiques : une
          page web d’erreur ou de connexion enregistrée à la place du document (lien expiré, session
          terminée), un document Word ou une image simplement renommés.
        </p>
        <p>
          Pour le vérifier, ouvrez le fichier avec un éditeur de texte : un vrai PDF commence par{' '}
          <code>%PDF-</code> suivi d’un numéro de version. Si vous lisez{' '}
          <code>&lt;!DOCTYPE html&gt;</code> ou <code>&lt;html&gt;</code>, c’est une page web :
          retournez sur le site, connectez-vous si besoin et téléchargez de nouveau le document.
        </p>
        <p>
          PDFCheck identifie le format réel avant toute analyse, d’après le contenu et non le nom,
          et indique le type trouvé (page web, document Word, image…).
        </p>
      </>
    ),
  },
  {
    id: 'structure',
    title: 'La structure du fichier est endommagée',
    content: (
      <>
        <p>
          Un logiciel défaillant peut écrire une table des objets erronée. Beaucoup de lecteurs la
          reconstruisent en silence, d’autres abandonnent : c’est pourquoi un même fichier s’ouvre
          dans votre navigateur mais pas dans votre lecteur habituel, ou l’inverse.
        </p>
        <p>
          Gardez toujours une copie de l’original, puis essayez une réparation. L’outil libre qpdf
          reconstruit la structure lorsqu’il le peut :
        </p>
        <Command>qpdf endommage.pdf repare.pdf</Command>
        <p>
          Ghostscript, lui, réécrit entièrement le document, ce qui sauve parfois des fichiers plus
          abîmés, au prix de certains éléments interactifs (formulaires, scripts) :
        </p>
        <Command>gs -o repare.pdf -sDEVICE=pdfwrite endommage.pdf</Command>
        <Note title="Documents signés">
          <p>
            Toute réécriture invalide une signature électronique. Pour un document signé, demandez
            un nouvel exemplaire à l’émetteur plutôt que de le réparer.
          </p>
        </Note>
        <p>
          Le contrôle <CheckName id="structure.cross-reference" /> de PDFCheck signale une table
          incohérente, et <CheckName id="structure.readability" /> indique si le document a pu être
          ouvert malgré tout.
        </p>
      </>
    ),
  },
  {
    id: 'mot-de-passe',
    title: 'Le PDF est protégé par un mot de passe',
    content: (
      <>
        <p>
          Un PDF peut porter deux protections distinctes. Le{' '}
          <strong>mot de passe d’ouverture</strong> empêche d’afficher le document tant qu’il n’est
          pas saisi ; le <strong>mot de passe de permissions</strong> laisse le document s’ouvrir
          mais restreint l’impression, la copie ou la modification.
        </p>
        <p>
          Seul l’émetteur peut fournir le mot de passe d’ouverture : demandez-le, ou demandez une
          version non protégée. Contourner une protection sans en avoir le droit peut être illégal.
        </p>
        <p>
          PDFCheck détecte la protection (<CheckName id="security.password-protection" />) et vous
          demande le mot de passe, qui reste dans votre navigateur ; sans lui, l’analyse porte sur
          le format et la structure du fichier.
        </p>
      </>
    ),
  },
  {
    id: 'formulaire-xfa',
    title: 'C’est un formulaire XFA',
    content: (
      <>
        <p>
          Certains formulaires administratifs utilisent la technologie XFA, abandonnée par la norme
          PDF 2.0. Quand le formulaire est entièrement généré par XFA (formulaire « dynamique »),
          seuls les logiciels Adobe pour ordinateur et quelques outils spécialisés l’affichent : les
          navigateurs, Aperçu (macOS) et la plupart des applications mobiles n’affichent qu’une page
          d’attente du type « Please wait… If this message is not eventually replaced by the proper
          contents of the document… ». Les formulaires « hybrides », qui contiennent aussi un
          formulaire PDF standard, s’ouvrent ailleurs, mais leur affichage peut différer d’un
          lecteur à l’autre.
        </p>
        <p>
          Ouvrez le fichier avec Adobe Acrobat Reader sur ordinateur, ou demandez à l’émetteur un
          formulaire standard. PDFCheck repère ces formulaires et indique s’ils sont dynamiques ou
          hybrides, avec le contrôle <CheckName id="forms.xfa" />.
        </p>
      </>
    ),
  },
  {
    id: 'lecteur',
    title: 'Le problème vient du lecteur ou de l’appareil',
    content: (
      <>
        <p>Si le fichier s’ouvre ailleurs, le document n’est probablement pas en cause :</p>
        <ul>
          <li>essayez un autre lecteur, par exemple celui de votre navigateur ;</li>
          <li>
            mettez à jour votre lecteur PDF : les versions anciennes gèrent mal certains formats
            récents ;
          </li>
          <li>désactivez temporairement les extensions du navigateur qui interceptent les PDF ;</li>
          <li>
            sur téléphone, un document très lourd peut dépasser la mémoire disponible : ouvrez-le
            sur un ordinateur ;
          </li>
          <li>
            les réglages de sécurité de certains lecteurs (mode protégé, blocage des fichiers venus
            d’Internet) peuvent empêcher l’affichage : vérifiez-les.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'messagerie',
    title: 'La pièce jointe a été mal transmise',
    content: (
      <>
        <p>
          Un message rédigé au format « texte enrichi » d’Outlook arrive chez certains destinataires
          avec une pièce jointe <code>winmail.dat</code> à la place des fichiers attendus. Demandez
          à l’expéditeur de renvoyer le message au format HTML ou texte, ou de partager un lien.
        </p>
        <p>
          Les filtres de sécurité des messageries peuvent aussi bloquer ou mettre en quarantaine un
          PDF contenant du JavaScript : PDFCheck le signale avec le contrôle{' '}
          <CheckName id="security.javascript" />.
        </p>
      </>
    ),
  },
  {
    id: 'drm',
    title: 'Le document est soumis à une gestion des droits',
    content: (
      <p>
        Certains éditeurs protègent leurs documents par un système de gestion des droits numériques
        qui impose un lecteur, un module complémentaire ou un compte particulier. Le document ne
        s’ouvre alors qu’avec l’outil indiqué par l’éditeur : aucune réparation n’est possible, ni
        souhaitable.
      </p>
    ),
  },
  {
    id: 'diagnostic',
    title: 'Faire le diagnostic avec PDFCheck',
    content: (
      <>
        <p>
          PDFCheck lit le fichier avec PDF.js, directement dans votre navigateur, sans l’envoyer. En
          quelques secondes, le rapport indique :
        </p>
        <ul>
          <li>
            si le fichier est vraiment un PDF (<CheckName id="structure.format" />) et, sinon, son
            format réel ;
          </li>
          <li>s’il est complet et si sa structure est cohérente ;</li>
          <li>
            s’il a pu être ouvert (<CheckName id="structure.readability" />) ;
          </li>
          <li>s’il est protégé, s’il s’agit d’un formulaire XFA ou s’il contient du JavaScript.</li>
        </ul>
        <p>
          Si l’analyse se déroule sans erreur, le fichier est vraisemblablement sain et la cause est
          à chercher du côté du lecteur ou de l’appareil.{' '}
          <Link href="/analyser-un-pdf-en-ligne">Lancer l’analyse</Link>.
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
          Message d’erreur, page d’attente, demande de mot de passe ou rien du tout : un PDF qui
          refuse de s’ouvrir n’est pas forcément perdu. Le symptôme oriente vers la cause, et la
          plupart des causes ont une solution simple.
        </p>
      }
      sections={sections}
      keyPoints={[
        'Un fichier tronqué ou un faux PDF (page web enregistrée en .pdf) sont les causes les plus fréquentes : retéléchargez-le.',
        'Une structure endommagée se répare parfois avec qpdf ou Ghostscript, sur une copie et jamais sur un document signé.',
        'Un formulaire XFA dynamique s’affiche avec Adobe Acrobat Reader sur ordinateur, pas dans un navigateur.',
        'Si le fichier s’ouvre ailleurs, changez ou mettez à jour le lecteur.',
      ]}
    />
  );
}
