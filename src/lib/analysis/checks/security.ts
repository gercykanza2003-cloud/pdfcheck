import { formatBytes, formatList, plural } from '@/lib/utils/format';
import type { Check, DocumentFacts, FindingDraft, PdfFacts } from '../types';
import {
  analyzedPages,
  coverageNote,
  info,
  pass,
  truncateList,
  unique,
  unverified,
} from './helpers';
import { LOCKED_REASON } from './requirements';

/** Pièces jointes normalisées des factures électroniques (Factur-X, ZUGFeRD, Order-X). */
const E_INVOICE_ATTACHMENTS = new Set([
  'factur-x.xml',
  'zugferd-invoice.xml',
  'zugferd.xml',
  'xrechnung.xml',
  'order-x.xml',
]);

const EXECUTABLE_TARGET =
  /\.(exe|bat|cmd|com|scr|ps1|vbs|vbe|js|jse|jar|sh|app|msi|lnk|hta)(\?|$)/i;

function doc(document: DocumentFacts | null): DocumentFacts {
  if (!document) throw new Error('Document non ouvert');
  return document;
}

/** Le document est-il chiffré ? Vrai/faux si connu, null sinon. */
function encryptionState(facts: PdfFacts): boolean | null {
  if (facts.access === 'password-required') return true;
  if (facts.document && !facts.document.unavailable.includes('metadata'))
    return facts.document.encrypted;
  return facts.raw.markers.encrypt > 0 ? true : null;
}

export const securityChecks: Check[] = [
  {
    id: 'security.password-protection',
    category: 'security',
    label: 'Protection par mot de passe',
    weight: 1,
    requires: [],
    run(facts) {
      if (facts.access === 'password-required') {
        return [
          info(
            'Protégé par un mot de passe d’ouverture',
            'Le document est chiffré et exige un mot de passe pour être ouvert. Aucun mot de passe n’ayant été fourni, son contenu n’a pas été analysé.',
            {
              recommendation:
                'Relancez l’analyse et saisissez le mot de passe pour obtenir un diagnostic complet.',
            },
          ),
        ];
      }
      if (facts.access === 'unreadable') {
        return facts.raw.markers.encrypt > 0
          ? [
              info(
                'Chiffrement déclaré',
                'Le fichier déclare un dictionnaire de chiffrement (/Encrypt), mais n’a pas pu être ouvert : la présence d’un mot de passe n’a pas pu être confirmée.',
                { heuristic: true },
              ),
            ]
          : [
              unverified(
                'Protection non vérifiée',
                'Le document n’a pas pu être ouvert par PDF.js.',
              ),
            ];
      }
      if (facts.passwordUsed) {
        return [
          info(
            'Protégé par un mot de passe d’ouverture',
            'Le document a été déverrouillé avec le mot de passe fourni. Celui-ci a été utilisé uniquement dans votre navigateur : il n’a été ni conservé, ni transmis.',
          ),
        ];
      }
      const encrypted = encryptionState(facts);
      if (encrypted === null) {
        return [
          unverified(
            'Chiffrement non vérifié',
            'Le document s’ouvre sans mot de passe, mais ses métadonnées de chiffrement n’ont pas pu être lues.',
          ),
        ];
      }
      if (encrypted) {
        return [
          info(
            'Chiffré, sans mot de passe d’ouverture',
            'Le document s’ouvre sans mot de passe : son chiffrement sert uniquement à déclarer des restrictions d’usage (voir ci-dessous).',
          ),
        ];
      }
      return [
        info(
          'Aucune protection par mot de passe',
          'Le document s’ouvre sans mot de passe et n’est pas chiffré : toute personne disposant du fichier peut le lire. C’est normal pour un document destiné à être diffusé.',
        ),
      ];
    },
  },
  {
    id: 'security.encryption-strength',
    category: 'security',
    label: 'Robustesse de l’algorithme de chiffrement',
    weight: 2,
    requires: [],
    run(facts) {
      if (encryptionState(facts) !== true || !facts.raw.encryption) return [];
      const { version, revision, keyLength, cryptFilterMethod } = facts.raw.encryption;
      if (version === 5 || revision === 6 || cryptFilterMethod === 'AESV3') {
        return [
          {
            ...pass('Chiffrement AES 256 bits', 'Algorithme robuste et recommandé.'),
            heuristic: true,
          },
        ];
      }
      if (version === 4 && cryptFilterMethod === 'AESV2') {
        return [
          {
            ...pass('Chiffrement AES 128 bits', 'Algorithme encore considéré comme sûr.'),
            heuristic: true,
          },
        ];
      }
      const isRc4 = version === 1 || version === 2 || (version === 4 && cryptFilterMethod === 'V2');
      if (!isRc4) return [];
      const bits = keyLength ?? (version === 1 ? 40 : 128);
      return [
        {
          severity: 'warning',
          title: `Chiffrement obsolète (RC4 ${bits} bits)`,
          message:
            'L’algorithme RC4 est considéré comme cassé : le contenu peut être déchiffré sans connaître le mot de passe.',
          recommendation:
            'Chiffrez de nouveau le document en AES 256 bits (option disponible dans les logiciels PDF récents).',
          heuristic: true,
        },
      ];
    },
  },
  {
    id: 'security.permissions',
    category: 'security',
    label: 'Restrictions d’usage',
    weight: 1,
    requires: ['permissions', 'metadata'],
    run(facts) {
      const document = doc(facts.document);
      if (!document.encrypted) return [];
      const { permissions } = document;
      if (!permissions) {
        return [
          pass('Aucune restriction d’usage', 'Impression, copie et modification autorisées.'),
        ];
      }
      const restricted: string[] = [];
      if (!permissions.print) restricted.push('impression');
      else if (!permissions.printHighQuality) restricted.push('impression haute qualité');
      if (!permissions.copy) restricted.push('copie du contenu');
      if (!permissions.modify) restricted.push('modification');
      if (!permissions.annotate) restricted.push('annotations');
      if (!permissions.fillForms) restricted.push('remplissage des formulaires');
      if (!permissions.assemble) restricted.push('assemblage des pages');

      const findings: FindingDraft[] = [];
      if (!permissions.copyForAccessibility) {
        findings.push({
          severity: 'warning',
          title: 'Lecture par les technologies d’assistance interdite',
          message:
            'Les restrictions déclarées interdisent aux technologies d’assistance (lecteurs d’écran) d’accéder au texte.',
          recommendation:
            'Dans les paramètres de sécurité, autorisez « l’accès au texte pour les technologies d’assistance ».',
        });
      }
      if (restricted.length > 0) {
        findings.push(
          info(
            'Restrictions d’usage déclarées',
            `Opérations restreintes : ${formatList(restricted)}. Ces restrictions sont déclaratives : de nombreux logiciels les ignorent et elles ne protègent pas réellement le contenu.`,
          ),
        );
      }
      return findings;
    },
  },
  {
    id: 'security.javascript',
    category: 'security',
    label: 'Code JavaScript intégré',
    weight: 3,
    requires: ['javascript'],
    run(facts) {
      const document = doc(facts.document);
      const textPages = facts.pages.filter((page) => page.javascriptEvents !== null);
      const pageEvents = textPages.filter((page) => (page.javascriptEvents ?? []).length > 0);
      const annotationPages = analyzedPages(facts, 'annotations').filter(
        (page) => page.annotations.javascriptActions > 0,
      );
      const annotationCount = annotationPages.reduce(
        (sum, page) => sum + page.annotations.javascriptActions,
        0,
      );
      const details: string[] = [];
      if (document.javascriptEvents.length > 0)
        details.push(`Document : ${document.javascriptEvents.join(', ')}`);
      if (pageEvents.length > 0)
        details.push(`Actions de page : ${plural(pageEvents.length, 'page')}`);
      if (annotationCount > 0) details.push(`Liens et champs de formulaire : ${annotationCount}`);

      const recommendation =
        'Supprimez le JavaScript s’il n’est pas indispensable, par exemple en réexportant le document ou avec la fonction d’optimisation de votre logiciel PDF.';
      if (details.length > 0) {
        return [
          {
            severity: 'warning',
            title: 'JavaScript intégré',
            message:
              'Le document contient du code JavaScript. Il sert parfois à automatiser des formulaires, mais c’est aussi un vecteur d’attaque courant : de nombreuses messageries et entreprises bloquent ces fichiers. PDFCheck n’exécute jamais ce code.',
            recommendation,
            pages: unique([...pageEvents, ...annotationPages].map((page) => page.pageNumber)),
            details,
          },
        ];
      }
      if (facts.raw.markers.javascript > 0) {
        return [
          {
            severity: 'warning',
            title: 'Marqueurs JavaScript détectés',
            message:
              'Des références à du code JavaScript figurent dans le fichier, en dehors des emplacements standard. Ce code n’est pas forcément exécuté par les lecteurs, mais sa présence est inhabituelle.',
            recommendation,
            heuristic: true,
          },
        ];
      }
      return [
        pass(
          'Aucun JavaScript détecté',
          `Ni le document ni les pages analysées${coverageNote(facts, textPages.length)} ne contiennent de code JavaScript.`,
        ),
      ];
    },
  },
  {
    id: 'security.launch-actions',
    category: 'security',
    label: 'Lancement d’applications externes',
    weight: 3,
    requires: [],
    run(facts) {
      const executables = unique(
        analyzedPages(facts, 'annotations').flatMap((page) => page.annotations.links.unsafe),
      ).filter((target) => EXECUTABLE_TARGET.test(target));
      if (facts.raw.markers.launch > 0 || executables.length > 0) {
        return [
          {
            severity: 'critical',
            title: 'Action de lancement d’application',
            message:
              'Le document contient une action capable d’ouvrir un fichier ou un programme externe (/Launch). C’est une technique employée par des documents malveillants.',
            recommendation:
              'N’ouvrez pas ce fichier dans un lecteur qui autorise ces actions et supprimez-les avant toute diffusion.',
            details: executables.length > 0 ? truncateList(executables) : undefined,
            heuristic: executables.length === 0,
          },
        ];
      }
      if (facts.access !== 'opened') {
        return [
          unverified(
            'Lancement d’application non vérifié',
            facts.access === 'password-required'
              ? `${LOCKED_REASON} Aucune action /Launch n’est visible dans les parties non chiffrées du fichier.`
              : 'Aucune action /Launch n’est visible dans les octets lisibles, mais le document n’a pas pu être ouvert.',
          ),
        ];
      }
      return [
        pass(
          'Aucun lancement d’application',
          'Le document ne déclenche l’ouverture d’aucun programme externe.',
        ),
      ];
    },
  },
  {
    id: 'security.attachments',
    category: 'security',
    label: 'Fichiers joints',
    weight: 2,
    requires: ['attachments'],
    run(facts) {
      const document = doc(facts.document);
      const attachments = document.attachments;
      const annotationAttachments = analyzedPages(facts, 'annotations').reduce(
        (total, page) => total + page.annotations.fileAttachments,
        0,
      );
      const total = attachments.length + annotationAttachments;
      if (total === 0) {
        if (facts.raw.markers.embeddedFile > 0) {
          return [
            {
              severity: 'warning',
              title: 'Fichier incorporé détecté',
              message:
                'Le fichier contient un flux de type « fichier incorporé » qui n’est référencé dans aucune liste de pièces jointes.',
              recommendation: 'Vérifiez l’origine du document avant de le diffuser.',
              heuristic: true,
            },
          ];
        }
        return [pass('Aucun fichier joint', 'Le document n’embarque aucun autre fichier.')];
      }
      const isEInvoice =
        annotationAttachments === 0 &&
        attachments.length > 0 &&
        attachments.every((file) => E_INVOICE_ATTACHMENTS.has(file.filename.toLowerCase()));
      const details = truncateList(
        attachments.map((file) => `${file.filename} (${formatBytes(file.size)})`),
      );
      if (annotationAttachments > 0)
        details.push(`Pièces jointes en annotation : ${annotationAttachments}`);
      if (isEInvoice) {
        return [
          info(
            'Facture électronique (Factur-X / ZUGFeRD)',
            'Le document embarque les données structurées d’une facture électronique. C’est le fonctionnement normal de ce format.',
            { details },
          ),
        ];
      }
      return [
        {
          severity: 'warning',
          title: plural(total, 'fichier joint', 'fichiers joints'),
          message:
            'PDFCheck n’ouvre pas les fichiers joints : leur contenu n’est pas analysé. Ils peuvent contenir des données confidentielles ou des logiciels malveillants.',
          recommendation:
            'Vérifiez la provenance de chaque pièce jointe et supprimez celles qui ne sont pas nécessaires.',
          details,
        },
      ];
    },
  },
  {
    id: 'security.form-submission',
    category: 'security',
    label: 'Envoi de données de formulaire',
    weight: 1,
    requires: [],
    run({ raw }) {
      if (raw.markers.submitForm === 0 && raw.markers.importData === 0) return [];
      return [
        info(
          'Envoi de données vers l’extérieur',
          'Le document contient une action capable de transmettre les données saisies dans le formulaire à une adresse externe, ou d’importer des données.',
          {
            recommendation: 'Vérifiez l’adresse de destination avant de remplir le formulaire.',
            heuristic: true,
          },
        ),
      ];
    },
  },
  {
    id: 'security.obfuscation',
    category: 'security',
    label: 'Noms PDF obfusqués',
    weight: 2,
    requires: [],
    run({ raw }) {
      if (raw.obfuscatedNameCount === 0) {
        return [
          {
            ...pass(
              'Aucune obfuscation détectée',
              'Les mots-clés sensibles lisibles dans le fichier sont écrits normalement.',
            ),
            heuristic: true,
          },
        ];
      }
      return [
        {
          severity: 'warning',
          title: 'Mots-clés obfusqués',
          message: `${plural(raw.obfuscatedNameCount, 'mot-clé sensible est écrit', 'mots-clés sensibles sont écrits')} avec des séquences d’échappement (#xx), une technique utilisée pour dissimuler du contenu actif aux antivirus.`,
          recommendation: 'Considérez ce document avec prudence et vérifiez sa provenance.',
          heuristic: true,
        },
      ];
    },
  },
  {
    id: 'security.rich-media',
    category: 'security',
    label: 'Contenus multimédias intégrés',
    weight: 1,
    requires: [],
    run({ raw }) {
      if (raw.markers.richMedia === 0) return [];
      return [
        info(
          'Contenu multimédia intégré',
          'Le document embarque un contenu RichMedia (Flash, 3D ou vidéo), obsolète et ignoré par la plupart des lecteurs actuels.',
          {
            recommendation:
              'Remplacez ce contenu par une image ou un lien vers une vidéo en ligne.',
            heuristic: true,
          },
        ),
      ];
    },
  },
  {
    id: 'security.signatures',
    category: 'security',
    label: 'Signatures électroniques',
    weight: 1,
    requires: ['metadata'],
    run(facts) {
      const document = doc(facts.document);
      const count = document.unavailable.includes('fields')
        ? 0
        : document.forms.signatureFieldCount;
      if (!document.signaturesPresent && count === 0) return [];
      return [
        info(
          count > 0 ? plural(count, 'champ de signature', 'champs de signature') : 'Document signé',
          'PDFCheck détecte les signatures mais ne vérifie pas leur validité cryptographique. Utilisez un lecteur compatible ou un service de validation eIDAS pour la contrôler.',
        ),
      ];
    },
  },
];
