/**
 * Contrat central du moteur d'analyse.
 *
 * Principe : distinguer ce qui est **absent** de ce qui est **inconnu**. Toute donnée qu'une opération
 * PDF.js n'a pas pu lire est consignée comme indisponible ; les contrôles qui en dépendent produisent
 * alors un résultat « non vérifié » au lieu d'une conclusion inventée.
 */

/**
 * Gravité d'un constat.
 * - `pass` et `info` : résultats **vérifiés** (conforme, ou fait neutre) ;
 * - `warning` et `critical` : **avertissements** (point d'attention, problème majeur) ;
 * - `unverified` : **non vérifié** (donnée inaccessible, hors limites ou erreur de lecture).
 */
export type Severity = 'critical' | 'warning' | 'unverified' | 'info' | 'pass';

export type CategoryId =
  | 'structure'
  | 'content'
  | 'metadata'
  | 'security'
  | 'accessibility'
  | 'pages'
  | 'fonts'
  | 'images'
  | 'forms'
  | 'optimization';

/* -------------------------------------------------------------------------- */
/* Fichier d'entrée                                                            */
/* -------------------------------------------------------------------------- */

export interface FileFacts {
  name: string;
  size: number;
  /** Empreinte SHA-256 ; null si l'API Web Crypto est indisponible (contexte non sécurisé). */
  sha256: string | null;
  /** Extension du nom de fichier, en minuscules, sans le point (null si absente). */
  extension: string | null;
  /** Position de la signature `%PDF-` détectée dans le contenu (type réel du fichier). */
  signatureOffset: number;
}

/* -------------------------------------------------------------------------- */
/* Faits bruts (lecture directe des octets, heuristique)                       */
/* -------------------------------------------------------------------------- */

export type RawMarker =
  | 'javascript'
  | 'launch'
  | 'embeddedFile'
  | 'openAction'
  | 'additionalActions'
  | 'richMedia'
  | 'submitForm'
  | 'importData'
  | 'goToRemote'
  | 'xfa'
  | 'encrypt'
  | 'objectStream'
  | 'uri';

export interface RawEncryption {
  version: number | null;
  revision: number | null;
  keyLength: number | null;
  /** Méthode du filtre crypté (/CFM) : V2 (RC4), AESV2, AESV3… */
  cryptFilterMethod: string | null;
}

export interface RawFacts {
  byteLength: number;
  headerVersion: string | null;
  headerOffset: number;
  eofMarkerCount: number;
  trailingByteCount: number;
  /** Le dernier `startxref` pointe-t-il vers une table de références valide ? null si introuvable. */
  startxrefValid: boolean | null;
  linearizationDictionary: boolean;
  /** Occurrences des noms PDF sensibles, hors flux et chaînes. */
  markers: Record<RawMarker, number>;
  obfuscatedNameCount: number;
  encryption: RawEncryption | null;
}

/* -------------------------------------------------------------------------- */
/* Faits issus de PDF.js — document                                            */
/* -------------------------------------------------------------------------- */

/** Opérations PDF.js de niveau document dont l'échec rend les données correspondantes inconnues. */
export type DocumentOperation =
  | 'metadata'
  | 'permissions'
  | 'markInfo'
  | 'viewerPreferences'
  | 'outline'
  | 'attachments'
  | 'javascript'
  | 'fields';

export interface DocumentInfoFacts {
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string | null;
  creator: string | null;
  producer: string | null;
  creationDate: string | null;
  modificationDate: string | null;
  creationDateRaw: string | null;
  modificationDateRaw: string | null;
  /** Clés renseignées du dictionnaire d'informations (Title, Author…). */
  fields: string[];
}

export interface XmpFacts {
  present: boolean;
  title: string | null;
  creators: string[];
  languages: string[];
}

export interface PermissionFacts {
  print: boolean;
  printHighQuality: boolean;
  copy: boolean;
  copyForAccessibility: boolean;
  modify: boolean;
  annotate: boolean;
  fillForms: boolean;
  assemble: boolean;
}

export interface AttachmentFacts {
  filename: string;
  size: number;
}

export interface FormFacts {
  acroForm: boolean;
  xfa: boolean;
  pureXfa: boolean;
  fieldCount: number;
  signatureFieldCount: number;
}

export interface DocumentFacts {
  pageCount: number;
  pdfVersion: string | null;
  info: DocumentInfoFacts;
  xmp: XmpFacts;
  /** Langue déclarée dans le catalogue (/Lang). */
  language: string | null;
  encrypted: boolean;
  encryptionFilter: string | null;
  /** null : aucune restriction déclarée. */
  permissions: PermissionFacts | null;
  linearized: boolean;
  /** /MarkInfo /Marked true dans le catalogue. */
  marked: boolean;
  displayDocTitle: boolean | null;
  outlineItemCount: number;
  attachments: AttachmentFacts[];
  javascriptEvents: string[];
  forms: FormFacts;
  signaturesPresent: boolean;
  portfolio: boolean;
  /** Opérations en échec : leurs données sont inconnues, pas absentes. */
  unavailable: DocumentOperation[];
}

/* -------------------------------------------------------------------------- */
/* Faits issus de PDF.js — pages                                               */
/* -------------------------------------------------------------------------- */

export type PageOperation = 'text' | 'content' | 'annotations' | 'structure' | 'javascript';

export interface ImageUse {
  pixelWidth: number;
  pixelHeight: number;
  /** Taille affichée, en points (1/72 de pouce). */
  displayWidth: number;
  displayHeight: number;
  /** Résolution effective : la plus faible des deux directions, en pixels par pouce. */
  effectivePpi: number;
}

export interface TextFacts {
  /** Caractères visibles (hors espaces). */
  charCount: number;
  wordCount: number;
  /** Caractères inexploitables : zone d'usage privé Unicode, caractère de remplacement. */
  unmappedCharCount: number;
  /** Adresses web écrites dans le texte (cliquables ou non). */
  urls: string[];
}

export interface PageContentFacts {
  fontIds: string[];
  images: ImageUse[];
  /** Opérations de dessin vectoriel (tracés remplis ou contourés, dégradés). */
  vectorPaintCount: number;
}

export interface LinkFacts {
  /** Liens web (http, https, ftp). */
  web: string[];
  email: string[];
  phone: string[];
  /** Liens vers une page ou une destination du document, actions de navigation. */
  internal: number;
  /** Cibles non standard : fichiers locaux, protocoles inconnus, lancement d'application. */
  unsafe: string[];
  /** Zones de lien sans aucune destination. */
  withoutTarget: number;
}

export interface AnnotationFacts {
  total: number;
  links: LinkFacts;
  widgets: number;
  fileAttachments: number;
  /** Annotations ou champs déclenchant du JavaScript. */
  javascriptActions: number;
}

export interface StructureFacts {
  figureCount: number;
  figuresWithoutAlt: number;
  /** Langues déclarées sur des éléments de structure. */
  languages: string[];
}

export interface PageFacts {
  pageNumber: number;
  /** Lecture de la page par PDF.js : false si sa structure est endommagée, null si non vérifiée. */
  readable: boolean | null;
  /** Dimensions en points, UserUnit appliqué, avant rotation. */
  width: number;
  height: number;
  rotation: number;
  /** null : non analysé (voir `skipped` et `failures`). */
  text: TextFacts | null;
  content: PageContentFacts | null;
  annotations: AnnotationFacts | null;
  /** null : pas d'arbre de structure pour cette page, ou non analysé. */
  structure: StructureFacts | null;
  javascriptEvents: string[] | null;
  /** Opérations non effectuées, car hors des limites d'analyse. */
  skipped: PageOperation[];
  /** Opérations en échec (erreur PDF.js ou délai dépassé). */
  failures: PageOperation[];
}

export interface FontFacts {
  id: string;
  name: string;
  type: string | null;
  embedded: boolean;
  subset: boolean;
  isType3: boolean;
  pages: number[];
}

/* -------------------------------------------------------------------------- */
/* Instantané complet                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Accès au contenu du document :
 * - `opened` : PDF.js a ouvert le document ;
 * - `password-required` : un mot de passe d'ouverture est exigé et n'a pas été fourni ;
 * - `unreadable` : PDF.js n'a pas pu ouvrir le fichier (structure endommagée ou non conforme).
 */
export type DocumentAccess = 'opened' | 'password-required' | 'unreadable';

export interface OpenError {
  kind: 'invalid-structure' | 'unexpected' | 'timeout';
  /** Message technique de PDF.js (nettoyé), utile au diagnostic. */
  message: string;
}

export interface AnalysisMeta {
  engineVersion: string;
  analyzedAt: string;
  durationMs: number;
  /** Limites effectivement appliquées. */
  pageLimits: { text: number; content: number };
  /** Analyse des pages interrompue (délai dépassé) ; les pages suivantes ne sont pas analysées. */
  interruptedAtPage: number | null;
}

export interface PdfFacts {
  file: FileFacts;
  raw: RawFacts;
  access: DocumentAccess;
  openError: OpenError | null;
  passwordUsed: boolean;
  /** null si le document n'a pas été ouvert. */
  document: DocumentFacts | null;
  pages: PageFacts[];
  fonts: FontFacts[];
  /** Début du texte extrait, pour vérifier visuellement la qualité de l'extraction. */
  textSample: { pageNumber: number; excerpt: string } | null;
  analysis: AnalysisMeta;
}

/* -------------------------------------------------------------------------- */
/* Contrôles, constats et rapport                                              */
/* -------------------------------------------------------------------------- */

export interface Finding {
  checkId: string;
  category: CategoryId;
  severity: Severity;
  title: string;
  message: string;
  recommendation?: string;
  pages?: number[];
  details?: string[];
  /** Le constat repose sur une lecture heuristique des octets. */
  heuristic?: boolean;
  /**
   * Court extrait du contenu du document, affiché à l'écran pour aider au diagnostic.
   * Contenu de l'utilisateur : jamais journalisé, retiré des rapports exportés (sanitizeReportForExport).
   */
  excerpt?: { pageNumber: number; text: string };
  /** Points retirés au score par ce constat (seul le constat le plus grave d'un contrôle en coûte). */
  penalty?: number;
}

export type FindingDraft = Omit<Finding, 'checkId' | 'category' | 'penalty'>;

/** Données dont un contrôle a besoin. S'il en manque une, il produit un résultat « non vérifié ». */
export type Requirement = 'opened' | DocumentOperation | 'text' | 'annotations' | 'content';

export interface Check {
  /** Identifiant stable `<catégorie>.<kebab-case>`, présent dans les exports JSON. */
  id: string;
  category: CategoryId;
  /** Libellé court, affiché dans le catalogue des contrôles. */
  label: string;
  /** Poids dans le score (importance). */
  weight: number;
  requires: readonly Requirement[];
  /** Fonction pure : aucune I/O, aucun accès à PDF.js. Tableau vide = non applicable. */
  run(facts: PdfFacts): FindingDraft[];
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';

/**
 * Statut d'un contrôle, déterminé par son constat le plus grave :
 * - `passed` : exécuté, aucun problème détecté (constats conformes ou informatifs) ;
 * - `warning` : au moins un avertissement ;
 * - `problem` : au moins un problème critique ;
 * - `unverified` : n'a pas pu être vérifié (donnée inaccessible, erreur, limite d'analyse) ;
 * - `not-applicable` : aucun élément concerné dans ce document.
 */
export type CheckStatus = 'passed' | 'warning' | 'problem' | 'unverified' | 'not-applicable';

/** Les trois catégories d'affichage des résultats. */
export type ResultGroup = 'problems' | 'warnings' | 'information';

export interface CheckResult {
  id: string;
  label: string;
  category: CategoryId;
  /** Poids du contrôle dans la grille de score. */
  weight: number;
  status: CheckStatus;
  /** Points retirés au score par ce contrôle (0 si aucun). */
  penalty: number;
  /** Constats du contrôle, du plus grave au moins grave. */
  findings: Finding[];
}

export interface CategoryResult {
  id: CategoryId;
  applicable: boolean;
  penalty: number;
  findings: Finding[];
}

export type LimitKind = 'scope' | 'coverage' | 'error';

/** Limite de l'analyse : ce que le rapport ne couvre pas, et pourquoi. */
export interface AnalysisLimit {
  id: string;
  /** `scope` : limite permanente de l'outil ; `coverage` : partie non analysée ; `error` : erreur rencontrée. */
  kind: LimitKind;
  title: string;
  description: string;
  pages?: number[];
}

export interface ReportSummary {
  /**
   * Score de diagnostic interne (0 à 100), calculé sur la grille des contrôles exécutés.
   * Ce n'est ni un score officiel, ni une mesure de conformité. null : non calculé.
   */
  score: number | null;
  grade: Grade | null;
  /** Nombre de contrôles par statut. */
  checks: Record<CheckStatus, number>;
  /** Contrôles réellement exécutés (tous sauf les non applicables). */
  executed: number;
  /** Somme des points retirés, avant plafonnement. */
  penaltyTotal: number;
  /** Le score a été plafonné en raison d'au moins un problème critique. */
  capped: boolean;
  /** Nombre de constats par gravité. */
  findings: Record<Severity, number>;
}

export interface Report {
  schemaVersion: 3;
  engineVersion: string;
  generatedAt: string;
  file: FileFacts;
  access: DocumentAccess;
  summary: ReportSummary;
  /** Résultats par contrôle, dans l'ordre du catalogue. */
  checks: CheckResult[];
  /** Synthèse par domaine technique. */
  categories: CategoryResult[];
  limits: AnalysisLimit[];
  facts: PdfFacts;
}

/* -------------------------------------------------------------------------- */
/* Exécution                                                                   */
/* -------------------------------------------------------------------------- */

export type AnalysisStage = 'reading' | 'scanning' | 'opening' | 'pages' | 'report';

export interface AnalysisProgress {
  stage: AnalysisStage;
  /** Avancement global, de 0 à 1. */
  ratio: number;
  page?: number;
  pageCount?: number;
}

export type PasswordReason = 'required' | 'incorrect';
