/** Version des règles d'analyse (indépendante de la version de l'application). */
export const ENGINE_VERSION = '2.0.0';

/** Taille maximale acceptée pour un fichier : 20 Mo. */
export const MAX_FILE_SIZE = 20 * 1024 * 1024;

/** La signature `%PDF-` doit figurer dans le premier kilo-octet (tolérance des lecteurs PDF). */
export const PDF_SIGNATURE_WINDOW = 1024;

/**
 * Limites de l'analyse par page. Au-delà, les pages ne sont pas analysées et le rapport le signale
 * explicitement dans ses limites (jamais de résultat extrapolé).
 */
export const PAGE_LIMITS = {
  /** Texte, liens, structure balisée et actions de page. */
  text: 500,
  /** Contenu graphique : polices, images et dessins (opération la plus coûteuse). */
  content: 200,
} as const;

/** Délais maximaux, en millisecondes, avant d'abandonner une opération PDF.js. */
export const TIMEOUTS = {
  open: 30_000,
  page: 20_000,
} as const;

/** Seuils de résolution effective des images, en pixels par pouce. */
export const IMAGE_PPI = {
  /** En dessous : rendu flou à l'impression. */
  low: 150,
  /** Au-dessus : poids inutile, 300 ppp suffisent pour l'impression. */
  excessive: 600,
  /** Images ignorées si affichées plus petites que ce côté (pictogrammes, puces), en points. */
  minDisplaySide: 36,
} as const;

/** Part de la surface d'une page couverte d'images au-delà de laquelle elle est « image pleine page ». */
export const IMAGE_PAGE_COVERAGE = 0.5;

/** Nombre de polices distinctes au-delà duquel le document est signalé. */
export const FONT_COUNT_THRESHOLD = 20;

/** Pages minimum pour recommander des signets. */
export const BOOKMARKS_MIN_PAGES = 10;

/** Pages : tolérance de comparaison des formats, en points. */
export const PAGE_SIZE_TOLERANCE = 2;

/** Part de caractères inexploitables au-delà de laquelle l'extraction est jugée défaillante. */
export const UNMAPPED_TEXT_RATIO = 0.1;

/** Nombre minimal de caractères pour évaluer la qualité de l'encodage du texte. */
export const MIN_CHARS_FOR_ENCODING_CHECK = 50;

/** Longueur de l'extrait de texte conservé dans le rapport (aide à vérifier l'extraction). */
export const TEXT_EXCERPT_LENGTH = 280;

/** Poids de fichier (octets). */
export const FILE_SIZE = {
  /** Au-delà : l'envoi par e-mail devient incertain avec certaines messageries. */
  heavy: 10 * 1024 * 1024,
  /** Au-delà : la linéarisation (affichage web rapide) devient utile. */
  linearizationUseful: 1024 * 1024,
  /** Poids moyen par page jugé élevé. */
  heavyPerPage: 1024 * 1024,
} as const;
