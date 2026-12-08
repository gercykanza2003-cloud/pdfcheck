import { formatNumber, formatPages, plural } from '@/lib/utils/format';
import { OPERATION_LABELS } from '../checks/requirements';
import type { AnalysisLimit, PageOperation, PdfFacts } from '../types';

const PAGE_OPERATION_LABELS: Record<PageOperation, string> = {
  text: 'Extraction du texte',
  annotations: 'Analyse des liens et annotations',
  structure: 'Lecture de la structure balisée',
  javascript: 'Lecture des actions de page',
  content: 'Analyse des polices, images et dessins',
};

/** Limites permanentes de l'outil, rappelées dans chaque rapport. */
export const SCOPE_LIMITS: readonly AnalysisLimit[] = [
  {
    id: 'scope.no-certification',
    kind: 'scope',
    title: 'Aucune attestation de conformité',
    description:
      'Ce rapport signale des indices techniques. Il ne certifie la conformité ni aux WCAG, ni au RGAA, ni aux normes PDF/UA ou PDF/A, qui exigent une vérification humaine et des outils de validation dédiés.',
  },
  {
    id: 'scope.no-ocr',
    kind: 'scope',
    title: 'Pas de reconnaissance de caractères',
    description:
      'Le texte présent sous forme d’image (pages numérisées, captures d’écran) n’est pas lu : seul le texte extractible est analysé.',
  },
  {
    id: 'scope.no-human-review',
    kind: 'scope',
    title: 'Contenu non évalué',
    description:
      'La qualité rédactionnelle, les contrastes, la mise en page, l’ordre de lecture et la pertinence des textes alternatifs ne sont pas évalués.',
  },
  {
    id: 'scope.active-content',
    kind: 'scope',
    title: 'Contenus actifs détectés, jamais exécutés',
    description:
      'JavaScript, actions automatiques et pièces jointes sont détectés mais ni exécutés, ni ouverts. PDFCheck n’est pas un antivirus.',
  },
];

function pagesWith(
  facts: PdfFacts,
  predicate: (operations: readonly PageOperation[]) => boolean,
  key: 'skipped' | 'failures',
) {
  return facts.pages.filter((page) => predicate(page[key])).map((page) => page.pageNumber);
}

/**
 * Inventaire de ce que le rapport ne couvre pas : limites de l'outil, parties du document non
 * analysées et erreurs rencontrées. Il est construit uniquement à partir des faits collectés.
 */
export function identifyLimits(facts: PdfFacts): AnalysisLimit[] {
  const limits: AnalysisLimit[] = [...SCOPE_LIMITS];
  const coverage = (limit: Omit<AnalysisLimit, 'kind'>) =>
    limits.push({ kind: 'coverage', ...limit });
  const error = (limit: Omit<AnalysisLimit, 'kind'>) => limits.push({ kind: 'error', ...limit });

  if (facts.access === 'password-required') {
    coverage({
      id: 'coverage.locked',
      title: 'Contenu chiffré non analysé',
      description:
        'Le document exige un mot de passe d’ouverture qui n’a pas été fourni. Seuls le format du fichier et sa structure non chiffrée ont été examinés ; les autres contrôles sont marqués « non vérifié ».',
    });
  }
  if (facts.access === 'unreadable') {
    coverage({
      id: 'coverage.unreadable',
      title: 'Document non analysé',
      description:
        'PDF.js n’a pas pu ouvrir le fichier. Seule la lecture directe de ses octets (format, version, marqueurs) a été possible ; les autres contrôles sont marqués « non vérifié ».',
    });
    if (facts.openError) {
      error({
        id: 'error.open',
        title: 'Échec d’ouverture par PDF.js',
        description: facts.openError.message,
      });
    }
  }

  const total = facts.document?.pageCount ?? 0;
  const { text, content } = facts.analysis.pageLimits;
  const textSkipped = pagesWith(facts, (operations) => operations.includes('text'), 'skipped');
  const contentSkipped = pagesWith(
    facts,
    (operations) => operations.includes('content'),
    'skipped',
  );
  const interrupted = facts.analysis.interruptedAtPage;

  if (interrupted !== null) {
    coverage({
      id: 'coverage.interrupted',
      title: 'Analyse interrompue',
      description: `Une opération de PDF.js a dépassé le délai autorisé à la page ${formatNumber(interrupted)} : les pages suivantes n’ont pas été analysées.`,
      pages: facts.pages.filter((page) => page.readable === null).map((page) => page.pageNumber),
    });
  }
  if (textSkipped.length > 0 && interrupted === null) {
    coverage({
      id: 'coverage.text-limit',
      title: 'Texte et liens analysés partiellement',
      description: `Le texte, les liens et la structure sont analysés sur les ${formatNumber(text)} premières pages (${formatNumber(total)} au total).`,
      pages: textSkipped,
    });
  }
  if (contentSkipped.length > 0 && interrupted === null) {
    coverage({
      id: 'coverage.content-limit',
      title: 'Polices et images analysées partiellement',
      description: `Les polices, images et dessins sont analysés sur les ${formatNumber(content)} premières pages (${formatNumber(total)} au total).`,
      pages: contentSkipped,
    });
  }
  if (facts.raw.markers.objectStream > 0) {
    coverage({
      id: 'coverage.object-streams',
      title: 'Lecture directe des octets partielle',
      description:
        'Le fichier compresse une partie de ses objets (flux d’objets) : les détections heuristiques par lecture directe peuvent être incomplètes. Les contrôles s’appuient en priorité sur PDF.js.',
    });
  }

  const document = facts.document;
  if (document) {
    if (document.attachments.length > 0) {
      coverage({
        id: 'coverage.attachments',
        title: 'Contenu des fichiers joints non analysé',
        description: `${plural(document.attachments.length, 'fichier joint est détecté', 'fichiers joints sont détectés')} mais n’est pas ouvert.`,
      });
    }
    if (document.signaturesPresent || document.forms.signatureFieldCount > 0) {
      coverage({
        id: 'coverage.signatures',
        title: 'Validité des signatures non vérifiée',
        description:
          'Les signatures électroniques sont détectées, mais leur validité cryptographique et la chaîne de certificats ne sont pas contrôlées.',
      });
    }
    if (document.forms.xfa) {
      coverage({
        id: 'coverage.xfa',
        title: 'Formulaire XFA non interprété',
        description:
          'Le contenu dynamique XFA n’est pas rendu : seule la couche PDF standard est analysée.',
      });
    }
    for (const operation of document.unavailable) {
      error({
        id: `error.document.${operation}`,
        title: 'Lecture impossible',
        description: `PDF.js n’a pas pu lire ${OPERATION_LABELS[operation]} : les contrôles qui en dépendent sont marqués « non vérifié ».`,
      });
    }
  }

  const unreadable = facts.pages
    .filter((page) => page.readable === false)
    .map((page) => page.pageNumber);
  if (unreadable.length > 0) {
    error({
      id: 'error.pages',
      title: plural(unreadable.length, 'page illisible', 'pages illisibles'),
      description: `PDF.js n’a pas pu lire ${formatPages(unreadable)} : leur contenu n’est pas analysé.`,
      pages: unreadable,
    });
  }
  for (const operation of Object.keys(PAGE_OPERATION_LABELS) as PageOperation[]) {
    const failed = facts.pages
      .filter((page) => page.readable === true && page.failures.includes(operation))
      .map((page) => page.pageNumber);
    if (failed.length === 0) continue;
    error({
      id: `error.page.${operation}`,
      title: `${PAGE_OPERATION_LABELS[operation]} : échec partiel`,
      description: `Erreur ou délai dépassé (${formatPages(failed)}) : ces pages ne sont pas couvertes par les contrôles correspondants.`,
      pages: failed,
    });
  }
  return limits;
}
