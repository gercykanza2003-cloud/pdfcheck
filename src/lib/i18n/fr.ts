import { MAX_FILE_SIZE } from '@/lib/analysis/constants';
import type { AnalysisErrorCode } from '@/lib/analysis/errors';
import type {
  AnalysisStage,
  CheckStatus,
  Grade,
  LimitKind,
  ResultGroup,
  Severity,
} from '@/lib/analysis/types';
import { formatBytes } from '@/lib/utils/format';

export type UploadErrorCode = AnalysisErrorCode | 'multiple-files';

const MAX_SIZE = formatBytes(MAX_FILE_SIZE);

/** Libellés de l'interface. Les textes des contrôles sont rédigés avec leur logique (lib/analysis/checks). */
export const fr = {
  meta: {
    title: 'PDFCheck : vérifiez vos PDF en ligne, sans les envoyer',
    description:
      'Vérifiez un PDF dans votre navigateur, sans l’envoyer : structure, polices, images, métadonnées, accessibilité. Score de diagnostic et rapport gratuits.',
  },
  a11y: {
    skipToContent: 'Aller au contenu principal',
    home: 'PDFCheck, retour à l’accueil',
    openMenu: 'Ouvrir le menu',
    closeMenu: 'Fermer le menu',
    mainNavigation: 'Navigation principale',
  },
  header: {
    cta: 'Analyser un PDF',
  },
  hero: {
    badge: 'Analyse 100 % locale',
    badgeDetail: ' : vos fichiers ne quittent jamais votre appareil',
    title: 'Analysez vos PDF',
    titleAccent: 'en quelques secondes',
    subtitle:
      'PDFCheck contrôle le format, la lisibilité, le texte, les liens, les métadonnées et la sécurité de vos documents, puis vous remet un rapport clair : problèmes détectés, avertissements et informations, chacun accompagné d’une recommandation.',
    trust: ['Sans inscription', 'Aucun fichier envoyé', 'Rapport PDF téléchargeable'],
  },
  uploader: {
    dropTitle: 'Glissez-déposez votre PDF ici',
    dropTitleTouch: 'Sélectionnez un PDF sur votre appareil',
    dropActive: 'Déposez le fichier pour l’ajouter',
    or: 'ou',
    browse: 'Parcourir mes fichiers',
    limits: `PDF jusqu’à ${MAX_SIZE} · traité localement dans votre navigateur`,
    analyze: 'Analyser mon PDF',
    analyzing: 'Analyse en cours…',
    viewReport: 'Voir le rapport',
    newAnalysis: 'Analyser un autre PDF',
    remove: 'Retirer le fichier',
    cancel: 'Annuler l’analyse',
    ready: 'Prêt pour l’analyse',
    done: 'Analyse terminée',
    replaceHint: 'Déposez un autre PDF pour le remplacer',
    inputLabel: 'Choisir un fichier PDF à analyser',
  },
  stages: {
    loading: 'Préparation du moteur d’analyse…',
    reading: 'Lecture du fichier…',
    scanning: 'Inspection de la structure du fichier…',
    opening: 'Ouverture du document…',
    pages: 'Analyse des pages…',
    report: 'Génération du rapport…',
  } satisfies Record<AnalysisStage | 'loading', string>,
  password: {
    required: 'Ce PDF est protégé par un mot de passe',
    incorrect: 'Mot de passe incorrect, veuillez réessayer',
    label: 'Mot de passe du document',
    submit: 'Déverrouiller',
    skip: 'Continuer sans mot de passe',
    note: 'Le mot de passe est utilisé uniquement dans votre navigateur. Sans lui, seuls le format et la structure du fichier sont vérifiés.',
    show: 'Afficher le mot de passe',
    hide: 'Masquer le mot de passe',
  },
  errors: {
    'empty-file': {
      title: 'Ce fichier est vide',
      description: 'Le fichier sélectionné ne contient aucune donnée. Vérifiez-le puis réessayez.',
    },
    'too-large': {
      title: 'Fichier trop volumineux',
      description: `PDFCheck accepte les fichiers jusqu’à ${MAX_SIZE}. Compressez le document ou découpez-le avant l’analyse.`,
    },
    'not-pdf': {
      title: 'Ce fichier n’est pas un PDF',
      description:
        'Son contenu ne correspond pas au format PDF, quel que soit son nom. Exportez votre document au format PDF, puis réessayez.',
    },
    'multiple-files': {
      title: 'Un seul fichier à la fois',
      description: 'Déposez ou sélectionnez un unique document PDF.',
    },
    'read-failed': {
      title: 'Lecture du fichier impossible',
      description:
        'Votre navigateur n’a pas pu lire ce fichier. Il a peut-être été déplacé ou supprimé entre-temps.',
    },
    'engine-failed': {
      title: 'Le moteur d’analyse n’a pas pu démarrer',
      description:
        'Votre navigateur a bloqué le chargement du moteur PDF.js. Rechargez la page ; si le problème persiste, vérifiez qu’une extension ne bloque pas les scripts du site.',
    },
    aborted: {
      title: 'Analyse annulée',
      description: 'Vous pouvez relancer l’analyse à tout moment.',
    },
    unknown: {
      title: 'Une erreur inattendue est survenue',
      description:
        'L’analyse n’a pas pu aboutir. Réessayez ; si le problème persiste, le fichier utilise peut-être une fonctionnalité non prise en charge.',
    },
  } satisfies Record<UploadErrorCode, { title: string; description: string }>,
  /** Statut d'un constat. « Réussi » plutôt que « conforme » : PDFCheck n'atteste aucune conformité. */
  severities: {
    critical: { label: 'Problème détecté' },
    warning: { label: 'Avertissement' },
    unverified: { label: 'Non vérifié' },
    info: { label: 'Information' },
    pass: { label: 'Réussi' },
  } satisfies Record<Severity, { label: string }>,
  checkStatuses: {
    passed: {
      label: 'Réussi',
      counter: 'Contrôles réussis',
      description: 'Exécutés sans problème détecté.',
    },
    warning: {
      label: 'Avertissement',
      counter: 'Avertissements',
      description: 'Points d’attention à examiner.',
    },
    problem: {
      label: 'Problème détecté',
      counter: 'Problèmes détectés',
      description: 'À corriger en priorité.',
    },
    unverified: {
      label: 'Non vérifié',
      counter: 'Non vérifiés',
      description: 'Impossibles à confirmer : aucune conclusion n’est affirmée.',
    },
    'not-applicable': {
      label: 'Non applicable',
      counter: 'Non applicables',
      description: 'Aucun élément concerné dans ce document.',
    },
  } satisfies Record<CheckStatus, { label: string; counter: string; description: string }>,
  resultGroups: {
    problems: {
      label: 'Problèmes détectés',
      description: 'Défauts avérés qui gênent l’usage du document : à corriger en priorité.',
      empty: 'Aucun problème détecté par les contrôles exécutés.',
    },
    warnings: {
      label: 'Avertissements',
      description:
        'Points d’attention : le document reste utilisable, mais ces points méritent d’être examinés.',
      empty: 'Aucun avertissement.',
    },
    information: {
      label: 'Informations',
      description:
        'Contrôles réussis et contrôles qui n’ont pas pu être vérifiés, avec la marche à suivre pour les vérifier.',
      empty: 'Aucune information.',
    },
  } satisfies Record<ResultGroup, { label: string; description: string; empty: string }>,
  limitKinds: {
    scope: 'Portée de l’outil',
    coverage: 'Parties non analysées',
    error: 'Erreurs rencontrées',
  } satisfies Record<LimitKind, string>,
  grades: {
    A: 'Excellent',
    B: 'Bon',
    C: 'À améliorer',
    D: 'Insuffisant',
    E: 'Très insuffisant',
  } satisfies Record<Grade, string>,
} as const;
