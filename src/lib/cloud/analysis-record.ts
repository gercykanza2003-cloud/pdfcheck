/**
 * Résumé d'une analyse destiné à l'historique en ligne de l'offre Pro (non activée : rien ne l'envoie).
 *
 * C'est la seule forme sous laquelle une analyse pourra quitter le navigateur, et seulement quand un
 * utilisateur connecté choisit de l'enregistrer. Il est construit par LISTE BLANCHE : statuts et compteurs
 * calculés par PDFCheck, caractéristiques techniques du fichier. Jamais de texte du document, de
 * métadonnée (titre, auteur…), de nom de fichier, d'adresse web, ni de message de constat (un message peut
 * citer le document). Ajouter un champ = décision documentée dans docs/MONETISATION.md, testée ici et
 * acceptée par le schéma SQL (supabase/migrations), qui dérive ses colonnes de ce format et refuse les
 * clés de `FORBIDDEN_RECORD_KEYS`.
 *
 * Une donnée inconnue reste `null` (jamais `false` ni 0), comme dans le rapport.
 */
import type {
  CheckStatus,
  DocumentAccess,
  Finding,
  Grade,
  LimitKind,
  Report,
  Severity,
} from '@/lib/analysis/types';

export const ANALYSIS_RECORD_VERSION = 1;

/**
 * Clés qui porteraient du contenu du document si elles apparaissaient dans un résumé (`info` n'y figure
 * pas : c'est aussi une gravité ; ses champs sensibles, `title`, `author`…, y sont). Le schéma SQL
 * refuse un résumé qui en contient une, à n'importe quel niveau (liste reprise dans
 * `private.json_has_content_keys`, vérifiée par supabase/tests/schema.test.ts).
 */
export const FORBIDDEN_RECORD_KEYS = [
  'excerpt',
  'text',
  'textSample',
  'message',
  'details',
  'recommendation',
  'description',
  'title',
  'author',
  'subject',
  'keywords',
  'creator',
  'producer',
  'creators',
  'languages',
  'xmp',
  'name',
  'fileName',
  'filename',
  'attachments',
  'urls',
  'web',
  'email',
  'phone',
  'unsafe',
  'javascriptEvents',
  'fonts',
  'pages',
  'findings',
  'facts',
  'openError',
] as const;

const SEVERITIES = [
  'critical',
  'warning',
  'unverified',
  'info',
  'pass',
] as const satisfies readonly Severity[];
const CHECK_STATUSES = [
  'passed',
  'warning',
  'problem',
  'unverified',
  'not-applicable',
] as const satisfies readonly CheckStatus[];

/** Identifiants stables du moteur (`structure.format`, `error.page.text`…) : rien d'autre ne passe. */
const IDENTIFIER = /^[a-z]+(?:\.[a-z0-9-]+)+$/;
const PDF_VERSION = /^\d\.\d$/;
const SHA256 = /^[0-9a-f]{64}$/;

export type SeverityCounts = Record<Severity, number>;

export interface AnalysisRecordCheck {
  id: string;
  status: CheckStatus;
  penalty: number;
  severityCounts: SeverityCounts;
  /** Nombre de pages distinctes citées par les constats du contrôle. */
  affectedPages: number;
}

export interface AnalysisRecordLimit {
  id: string;
  kind: LimitKind;
  affectedPages: number;
}

export interface AnalysisRecord {
  recordVersion: typeof ANALYSIS_RECORD_VERSION;
  reportSchemaVersion: number;
  engineVersion: string;
  analyzedAt: string;
  access: DocumentAccess;
  passwordUsed: boolean;
  document: {
    sizeBytes: number;
    sha256: string | null;
    pageCount: number | null;
    pdfVersion: string | null;
    encrypted: boolean | null;
    /** Document balisé (/MarkInfo /Marked). */
    tagged: boolean | null;
    linearized: boolean | null;
  };
  summary: {
    score: number | null;
    grade: Grade | null;
    capped: boolean;
    executed: number;
    checks: Record<CheckStatus, number>;
    severityCounts: SeverityCounts;
  };
  checks: AnalysisRecordCheck[];
  limits: AnalysisRecordLimit[];
}

function identifier(value: string): string {
  // Message volontairement générique : la valeur refusée n'est jamais journalisée.
  if (!IDENTIFIER.test(value)) throw new Error('Identifiant inattendu dans le rapport.');
  return value;
}

function pick<Key extends string>(
  source: Record<Key, number>,
  keys: readonly Key[],
): Record<Key, number> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Record<Key, number>;
}

function severityCounts(findings: readonly Finding[]): SeverityCounts {
  const counts = Object.fromEntries(SEVERITIES.map((severity) => [severity, 0])) as SeverityCounts;
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}

function distinctPages(items: readonly { pages?: number[] }[]): number {
  return new Set(items.flatMap((item) => item.pages ?? [])).size;
}

export function toAnalysisRecord(report: Report): AnalysisRecord {
  const { facts } = report;
  const document = facts.document;
  const pdfVersion = document?.pdfVersion ?? facts.raw.headerVersion;
  return {
    recordVersion: ANALYSIS_RECORD_VERSION,
    reportSchemaVersion: report.schemaVersion,
    engineVersion: report.engineVersion,
    analyzedAt: report.generatedAt,
    access: report.access,
    passwordUsed: facts.passwordUsed,
    document: {
      sizeBytes: report.file.size,
      sha256:
        report.file.sha256 !== null && SHA256.test(report.file.sha256) ? report.file.sha256 : null,
      pageCount: document?.pageCount ?? null,
      pdfVersion: pdfVersion !== null && PDF_VERSION.test(pdfVersion) ? pdfVersion : null,
      // Sans ouverture, seul un mot de passe exigé prouve le chiffrement ; sinon l'information est inconnue.
      encrypted: document
        ? document.encrypted
        : report.access === 'password-required'
          ? true
          : null,
      tagged: document && !document.unavailable.includes('markInfo') ? document.marked : null,
      linearized: document ? document.linearized : null,
    },
    summary: {
      score: report.summary.score,
      grade: report.summary.grade,
      capped: report.summary.capped,
      executed: report.summary.executed,
      checks: pick(report.summary.checks, CHECK_STATUSES),
      severityCounts: pick(report.summary.findings, SEVERITIES),
    },
    checks: report.checks.map((check) => ({
      id: identifier(check.id),
      status: check.status,
      penalty: check.penalty,
      severityCounts: severityCounts(check.findings),
      affectedPages: distinctPages(check.findings),
    })),
    limits: report.limits.map((limit) => ({
      id: identifier(limit.id),
      kind: limit.kind,
      affectedPages: distinctPages([limit]),
    })),
  };
}
