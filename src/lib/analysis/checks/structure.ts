import { formatNumber, ofPages, plural } from '@/lib/utils/format';
import type { Check, FindingDraft } from '../types';
import { pass, unverified } from './helpers';
import { LOCKED_REASON } from './requirements';

const REPAIR_ADVICE =
  'Réenregistrez le document depuis son logiciel d’origine, ou réparez-le avec un outil PDF (« Enregistrer sous », qpdf).';

/** Différence explicite entre un PDF illisible et un PDF numérisé, souvent confondus. */
const NOT_A_SCAN =
  'Il ne s’agit pas d’un document numérisé : un PDF numérisé reste lisible, ses pages sont simplement des images.';

export const structureChecks: Check[] = [
  {
    id: 'structure.format',
    category: 'structure',
    label: 'Format PDF (type réel du fichier)',
    weight: 2,
    requires: [],
    run({ raw, file }) {
      const findings: FindingDraft[] = [];
      const signature = `%PDF-${raw.headerVersion ?? ''}`;
      if (raw.headerOffset === -1) {
        findings.push({
          severity: 'critical',
          title: 'Signature PDF absente',
          message: 'Le contenu du fichier ne commence pas par la signature « %PDF- » attendue.',
          recommendation: REPAIR_ADVICE,
        });
      } else if (raw.headerOffset > 0) {
        findings.push({
          severity: 'warning',
          title: 'Données avant l’en-tête PDF',
          message: `La signature « ${signature} » commence à l’octet ${formatNumber(raw.headerOffset)} au lieu du début du fichier. La plupart des lecteurs le tolèrent, mais des outils stricts (validateurs, chaînes d’impression) peuvent refuser le fichier.`,
          recommendation: REPAIR_ADVICE,
        });
      } else {
        findings.push(
          pass(
            'Format PDF vérifié',
            `Le contenu commence par la signature « ${signature} » : il s’agit bien d’un fichier PDF, quel que soit son nom.`,
          ),
        );
      }
      if (file.extension !== 'pdf') {
        findings.push({
          severity: 'info',
          title: 'Extension de fichier inhabituelle',
          message: file.extension
            ? `Le fichier porte l’extension « .${file.extension} » alors que son contenu est un PDF.`
            : 'Le nom du fichier ne comporte pas d’extension alors que son contenu est un PDF.',
          recommendation:
            'Renommez-le avec l’extension .pdf pour que les logiciels l’ouvrent correctement.',
        });
      }
      return findings;
    },
  },
  {
    id: 'structure.readability',
    category: 'structure',
    label: 'Lisibilité du document',
    weight: 3,
    requires: [],
    run(facts) {
      if (facts.access === 'password-required') {
        return [unverified('Lisibilité non vérifiée', LOCKED_REASON)];
      }
      if (facts.access === 'unreadable') {
        const detail = facts.openError?.message
          ? ` Détail technique : « ${facts.openError.message} ».`
          : '';
        return [
          {
            severity: 'critical',
            title: 'Document illisible',
            message:
              facts.openError?.kind === 'timeout'
                ? `PDF.js n’a pas pu ouvrir ce fichier dans le délai imparti : sa structure est probablement anormale ou très complexe. ${NOT_A_SCAN}`
                : `PDF.js n’a pas pu ouvrir ce fichier : sa structure est endommagée ou non conforme à la norme PDF.${detail} ${NOT_A_SCAN}`,
            recommendation: `${REPAIR_ADVICE} Si le fichier provient d’un téléchargement, récupérez une nouvelle copie.`,
          },
        ];
      }
      const unreadable = facts.pages
        .filter((page) => page.readable === false)
        .map((page) => page.pageNumber);
      const unknown = facts.pages
        .filter((page) => page.readable === null)
        .map((page) => page.pageNumber);
      const findings: FindingDraft[] = [];
      if (unreadable.length > 0) {
        findings.push({
          severity: 'critical',
          title: plural(unreadable.length, 'page illisible', 'pages illisibles'),
          message: `PDF.js a ouvert le document mais pas la structure ${ofPages(unreadable)} : ce contenu ne peut pas être affiché. ${NOT_A_SCAN}`,
          recommendation: REPAIR_ADVICE,
          pages: unreadable,
        });
      }
      if (unknown.length > 0) {
        findings.push(
          unverified(
            'Lisibilité partiellement vérifiée',
            `L’analyse a été interrompue (délai dépassé) : la lisibilité ${ofPages(unknown)} n’a pas été vérifiée.`,
            { pages: unknown },
          ),
        );
      }
      if (findings.length === 0) {
        const total = facts.document?.pageCount ?? facts.pages.length;
        findings.push(
          pass(
            'Document lisible',
            total > 1
              ? `PDF.js a ouvert le document et ses ${formatNumber(total)} pages.`
              : 'PDF.js a ouvert le document et sa page.',
          ),
        );
      }
      return findings;
    },
  },
  {
    id: 'structure.version',
    category: 'structure',
    label: 'Version de la norme PDF',
    weight: 1,
    requires: [],
    run({ raw, document }) {
      const version = document?.pdfVersion ?? raw.headerVersion;
      if (!version) return [];
      const numeric = Number(version);
      if (numeric < 1.4) {
        return [
          {
            severity: 'info',
            title: `Version PDF ancienne (${version})`,
            message:
              'Cette version ne prend en charge ni la transparence ni le balisage d’accessibilité.',
            recommendation: 'Exportez le document en PDF 1.7, ou en PDF/A s’il doit être archivé.',
          },
        ];
      }
      if (numeric >= 2) {
        return [
          {
            severity: 'info',
            title: `PDF ${version}`,
            message:
              'Dernière version de la norme. Des logiciels anciens peuvent l’ouvrir de façon incomplète.',
          },
        ];
      }
      return [pass(`PDF ${version}`, 'Version prise en charge par tous les lecteurs actuels.')];
    },
  },
  {
    id: 'structure.cross-reference',
    category: 'structure',
    label: 'Table des références croisées',
    weight: 2,
    requires: [],
    run({ raw, access }) {
      const repaired =
        access === 'opened' ? ' PDF.js a pu reconstruire la structure à la lecture.' : '';
      if (raw.startxrefValid === null) {
        return [
          {
            severity: 'warning',
            title: 'Pointeur de fin de fichier introuvable',
            message: `Le mot-clé « startxref », qui indique où commence la table des objets, est absent.${repaired}`,
            recommendation: REPAIR_ADVICE,
            heuristic: true,
          },
        ];
      }
      if (!raw.startxrefValid) {
        return [
          {
            severity: 'warning',
            title: 'Table des références croisées invalide',
            message: `Le pointeur « startxref » ne désigne pas une table de références valide : les lecteurs doivent reconstruire la structure du fichier, ce qui ralentit l’ouverture et peut masquer des contenus endommagés.${repaired}`,
            recommendation: REPAIR_ADVICE,
            heuristic: true,
          },
        ];
      }
      return [
        {
          ...pass(
            'Structure interne cohérente',
            'La table des références croisées est correctement référencée.',
          ),
          heuristic: true,
        },
      ];
    },
  },
  {
    id: 'structure.end-of-file',
    category: 'structure',
    label: 'Fin de fichier complète',
    weight: 1.5,
    requires: [],
    run(facts) {
      const { raw } = facts;
      if (raw.eofMarkerCount === 0) {
        const readable =
          facts.access === 'opened' && facts.pages.every((page) => page.readable !== false);
        return [
          {
            severity: readable ? 'warning' : 'critical',
            title: 'Fichier probablement tronqué',
            message: readable
              ? 'Le marqueur de fin de fichier « %%EOF » est absent : le fichier a peut-être été mal téléchargé ou copié. Son contenu a néanmoins pu être lu.'
              : 'Le marqueur de fin de fichier « %%EOF » est absent : le fichier a sans doute été mal téléchargé ou mal copié.',
            recommendation: 'Récupérez une copie complète du fichier à sa source.',
            heuristic: true,
          },
        ];
      }
      if (raw.trailingByteCount > 0) {
        return [
          {
            severity: 'info',
            title: 'Données après la fin du fichier',
            message: `${plural(raw.trailingByteCount, 'octet')} suivent le dernier marqueur « %%EOF ». Sans incidence pour la plupart des lecteurs, ces données peuvent provenir d’un fichier précédent.`,
            heuristic: true,
          },
        ];
      }
      return [pass('Fin de fichier correcte', 'Le fichier se termine par le marqueur attendu.')];
    },
  },
  {
    id: 'structure.incremental-updates',
    category: 'structure',
    label: 'Révisions incrémentales',
    weight: 1,
    requires: [],
    run({ raw, document }) {
      const updates = Math.max(0, raw.eofMarkerCount - 1 - (raw.linearizationDictionary ? 1 : 0));
      if (updates === 0) {
        return [
          {
            ...pass(
              'Aucune révision incrémentale',
              'Le fichier ne contient qu’une seule version de son contenu.',
            ),
            heuristic: true,
          },
        ];
      }
      const signed = document?.signaturesPresent === true;
      return [
        {
          severity: 'info',
          title: plural(updates, 'révision incrémentale', 'révisions incrémentales'),
          message: signed
            ? 'Le document a été modifié par ajout de révisions, ce qui est normal pour un document signé : chaque signature fige une version.'
            : 'Le document a été modifié par ajout de révisions successives. Les versions précédentes restent présentes dans le fichier et peuvent être récupérées (texte supprimé, données masquées).',
          recommendation: signed
            ? undefined
            : 'Avant une diffusion externe, réenregistrez le document avec « Enregistrer sous » pour ne conserver que la version finale.',
          heuristic: true,
        },
      ];
    },
  },
];
