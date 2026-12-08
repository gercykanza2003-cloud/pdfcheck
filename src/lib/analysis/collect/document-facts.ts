import { PermissionFlag, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { TIMEOUTS } from '../constants';
import { parsePdfDate } from '../pdf-date';
import { withTimeout } from '../pdfjs/timeout';
import type {
  AttachmentFacts,
  DocumentFacts,
  DocumentInfoFacts,
  DocumentOperation,
  FormFacts,
  PermissionFacts,
  XmpFacts,
} from '../types';
import { cleanText, entriesOf, isRecord, type UnknownRecord } from './shared';
import { parseXmp } from './xmp';

/** Clés standard du dictionnaire d'informations (ISO 32000, §14.3.3). */
const INFO_KEYS = [
  'Title',
  'Author',
  'Subject',
  'Keywords',
  'Creator',
  'Producer',
  'CreationDate',
  'ModDate',
  'Trapped',
] as const;

const MAX_MEASURED_ATTACHMENTS = 50;

function readInfo(info: UnknownRecord): DocumentInfoFacts {
  const creationDateRaw = cleanText(info.CreationDate);
  const modificationDateRaw = cleanText(info.ModDate);
  const custom = isRecord(info.Custom) ? Object.keys(info.Custom) : [];
  return {
    title: cleanText(info.Title),
    author: cleanText(info.Author),
    subject: cleanText(info.Subject),
    keywords: cleanText(info.Keywords),
    creator: cleanText(info.Creator),
    producer: cleanText(info.Producer),
    creationDate: parsePdfDate(creationDateRaw),
    modificationDate: parsePdfDate(modificationDateRaw),
    creationDateRaw,
    modificationDateRaw,
    fields: [
      ...INFO_KEYS.filter((key) => {
        const value = info[key];
        return typeof value === 'string' ? cleanText(value) !== null : isRecord(value);
      }),
      ...custom,
    ],
  };
}

function readXmp(metadata: unknown): XmpFacts {
  if (!isRecord(metadata) || typeof metadata.getRaw !== 'function') {
    return { present: false, title: null, creators: [], languages: [] };
  }
  let raw: unknown = null;
  try {
    raw = (metadata.getRaw as () => unknown).call(metadata);
  } catch {
    raw = null;
  }
  return parseXmp(typeof raw === 'string' ? raw : null);
}

function readPermissions(flags: unknown): PermissionFacts | null {
  if (flags === null || flags === undefined) return null;
  const allowed = new Set<number>(
    flags instanceof Set || Array.isArray(flags) ? (flags as Iterable<number>) : [],
  );
  const permissions: PermissionFacts = {
    print: allowed.has(PermissionFlag.PRINT),
    printHighQuality: allowed.has(PermissionFlag.PRINT_HIGH_QUALITY),
    copy: allowed.has(PermissionFlag.COPY),
    copyForAccessibility: allowed.has(PermissionFlag.COPY_FOR_ACCESSIBILITY),
    modify: allowed.has(PermissionFlag.MODIFY_CONTENTS),
    annotate: allowed.has(PermissionFlag.MODIFY_ANNOTATIONS),
    fillForms: allowed.has(PermissionFlag.FILL_INTERACTIVE_FORMS),
    assemble: allowed.has(PermissionFlag.ASSEMBLE),
  };
  // Toutes les opérations autorisées : aucune restriction effective.
  return Object.values(permissions).every(Boolean) ? null : permissions;
}

type OutlineNode = { items?: OutlineNode[] };

function countOutline(items: OutlineNode[] | null | undefined, depth = 0): number {
  if (!Array.isArray(items) || depth > 32) return 0;
  return items.reduce((total, item) => total + 1 + countOutline(item.items, depth + 1), 0);
}

function readForms(info: UnknownRecord, fieldObjects: unknown, isPureXfa: boolean): FormFacts {
  const fields = entriesOf(fieldObjects);
  const signatureFieldCount = fields.filter(
    ([, objects]) =>
      Array.isArray(objects) &&
      objects.some((object) => isRecord(object) && object.type === 'signature'),
  ).length;
  return {
    acroForm: info.IsAcroFormPresent === true,
    xfa: info.IsXFAPresent === true,
    pureXfa: isPureXfa,
    fieldCount: fields.length,
    signatureFieldCount,
  };
}

/**
 * Collecte les faits de niveau document. Chaque appel PDF.js est isolé : son échec est consigné dans
 * `unavailable` (donnée inconnue) au lieu d'être confondu avec une absence (donnée vide).
 */
export async function collectDocumentFacts(
  doc: PDFDocumentProxy,
  timeoutMs: number = TIMEOUTS.page,
): Promise<DocumentFacts> {
  const unavailable: DocumentOperation[] = [];
  const attempt = async <T>(operation: DocumentOperation, call: () => Promise<T>) => {
    try {
      return await withTimeout(call(), timeoutMs);
    } catch {
      unavailable.push(operation);
      return null;
    }
  };

  const [
    metadata,
    permissions,
    markInfo,
    viewerPreferences,
    outline,
    attachments,
    jsActions,
    fields,
  ] = await Promise.all([
    attempt('metadata', () => doc.getMetadata()),
    attempt('permissions', () => doc.getPermissions()),
    attempt('markInfo', () => doc.getMarkInfo()),
    attempt('viewerPreferences', () => doc.getViewerPreferences()),
    attempt('outline', () => doc.getOutline()),
    attempt('attachments', () => doc.getAttachments()),
    attempt('javascript', () => doc.getJSActions()),
    attempt('fields', () => doc.getFieldObjects()),
  ]);

  const info: UnknownRecord = isRecord(metadata?.info) ? metadata.info : {};
  const encryptionFilter = cleanText(info.EncryptFilterName);
  const preferences = Object.fromEntries(entriesOf(viewerPreferences));
  let isPureXfa = false;
  try {
    isPureXfa = doc.isPureXfa;
  } catch {
    isPureXfa = false;
  }

  // PDF.js 6 charge le contenu des pièces jointes à la demande : on ne le lit que pour sa taille.
  const attachmentFacts: AttachmentFacts[] = await Promise.all(
    entriesOf(attachments).map(async ([id, attachment], index) => {
      const record = isRecord(attachment) ? attachment : {};
      let content: unknown = record.content;
      if (!ArrayBuffer.isView(content) && index < MAX_MEASURED_ATTACHMENTS) {
        content = await attempt('attachments', () => doc.getAttachmentContent(id));
      }
      return {
        filename: cleanText(record.filename) ?? id,
        size: ArrayBuffer.isView(content) ? content.byteLength : 0,
      };
    }),
  );

  return {
    pageCount: doc.numPages,
    pdfVersion: cleanText(info.PDFFormatVersion),
    info: readInfo(info),
    xmp: readXmp(metadata?.metadata),
    language: cleanText(info.Language),
    encrypted: encryptionFilter !== null,
    encryptionFilter,
    permissions: readPermissions(permissions),
    linearized: info.IsLinearized === true,
    marked: isRecord(markInfo) && markInfo.Marked === true,
    displayDocTitle:
      typeof preferences.DisplayDocTitle === 'boolean' ? preferences.DisplayDocTitle : null,
    outlineItemCount: countOutline(outline as OutlineNode[] | null),
    attachments: attachmentFacts,
    javascriptEvents: entriesOf(jsActions).map(([event]) => event),
    forms: readForms(info, fields, isPureXfa),
    signaturesPresent: info.IsSignaturesPresent === true,
    portfolio: info.IsCollectionPresent === true,
    unavailable: [...new Set(unavailable)],
  };
}
