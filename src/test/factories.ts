import type {
  AnnotationFacts,
  DocumentFacts,
  FontFacts,
  PageFacts,
  PdfFacts,
  RawEncryption,
  RawFacts,
} from '@/lib/analysis/types';

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly unknown[]
    ? T[K]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

type RawOverrides = Omit<DeepPartial<RawFacts>, 'encryption'> & {
  encryption?: Partial<RawEncryption> | null;
};

function makeRaw(overrides: RawOverrides = {}): RawFacts {
  const base: RawFacts = {
    byteLength: 10_000,
    headerVersion: '1.7',
    headerOffset: 0,
    eofMarkerCount: 1,
    trailingByteCount: 0,
    startxrefValid: true,
    linearizationDictionary: false,
    markers: {
      javascript: 0,
      launch: 0,
      embeddedFile: 0,
      openAction: 0,
      additionalActions: 0,
      richMedia: 0,
      submitForm: 0,
      importData: 0,
      goToRemote: 0,
      xfa: 0,
      encrypt: 0,
      objectStream: 0,
      uri: 0,
    },
    obfuscatedNameCount: 0,
    encryption: null,
  };
  return {
    ...base,
    ...overrides,
    markers: { ...base.markers, ...overrides.markers },
    encryption:
      overrides.encryption === undefined || overrides.encryption === null
        ? (overrides.encryption ?? base.encryption)
        : {
            version: null,
            revision: null,
            keyLength: null,
            cryptFilterMethod: null,
            ...overrides.encryption,
          },
  } as RawFacts;
}

function makeDocument(overrides: DeepPartial<DocumentFacts> = {}): DocumentFacts {
  const base: DocumentFacts = {
    pageCount: 1,
    pdfVersion: '1.7',
    info: {
      title: 'Rapport annuel 2026',
      author: 'Service communication',
      subject: null,
      keywords: null,
      creator: null,
      producer: null,
      creationDate: '2026-01-10T10:00:00.000Z',
      modificationDate: '2026-01-12T10:00:00.000Z',
      creationDateRaw: 'D:20260110100000Z',
      modificationDateRaw: 'D:20260112100000Z',
      fields: ['Title', 'Author', 'CreationDate', 'ModDate'],
    },
    xmp: { present: true, title: 'Rapport annuel 2026', creators: [], languages: [] },
    language: 'fr-FR',
    encrypted: false,
    encryptionFilter: null,
    permissions: null,
    linearized: false,
    marked: true,
    displayDocTitle: true,
    outlineItemCount: 0,
    attachments: [],
    javascriptEvents: [],
    forms: { acroForm: false, xfa: false, pureXfa: false, fieldCount: 0, signatureFieldCount: 0 },
    signaturesPresent: false,
    portfolio: false,
    unavailable: [],
  };
  return {
    ...base,
    ...overrides,
    info: { ...base.info, ...overrides.info },
    xmp: { ...base.xmp, ...overrides.xmp },
    forms: { ...base.forms, ...overrides.forms },
  } as DocumentFacts;
}

export function makeAnnotations(overrides: DeepPartial<AnnotationFacts> = {}): AnnotationFacts {
  const base: AnnotationFacts = {
    total: 0,
    links: { web: [], email: [], phone: [], internal: 0, unsafe: [], withoutTarget: 0 },
    widgets: 0,
    fileAttachments: 0,
    javascriptActions: 0,
  };
  return { ...base, ...overrides, links: { ...base.links, ...overrides.links } } as AnnotationFacts;
}

export function makePage(pageNumber: number, overrides: Partial<PageFacts> = {}): PageFacts {
  return {
    pageNumber,
    readable: true,
    width: 595.28,
    height: 841.89,
    rotation: 0,
    text: { charCount: 1200, wordCount: 200, unmappedCharCount: 0, urls: [] },
    content: { fontIds: ['f1'], images: [], vectorPaintCount: 4 },
    annotations: makeAnnotations(),
    structure: { figureCount: 0, figuresWithoutAlt: 0, languages: [] },
    javascriptEvents: [],
    skipped: [],
    failures: [],
    ...overrides,
  };
}

export function makeFont(overrides: Partial<FontFacts> = {}): FontFacts {
  return {
    id: 'f1',
    name: 'Inter-Regular',
    type: 'TrueType',
    embedded: true,
    subset: true,
    isType3: false,
    pages: [1],
    ...overrides,
  };
}

interface FactsOverrides {
  raw?: RawOverrides;
  document?: DeepPartial<DocumentFacts>;
  pages?: PageFacts[];
  fonts?: FontFacts[];
  file?: Partial<PdfFacts['file']>;
  analysis?: Partial<PdfFacts['analysis']>;
  access?: PdfFacts['access'];
  openError?: PdfFacts['openError'];
  passwordUsed?: boolean;
  textSample?: PdfFacts['textSample'];
}

/** Faits d'un document « sain » par défaut, à surcharger dans chaque test. */
export function makeFacts(overrides: FactsOverrides = {}): PdfFacts {
  const access = overrides.access ?? 'opened';
  const pages = access === 'opened' ? (overrides.pages ?? [makePage(1)]) : [];
  return {
    file: {
      name: 'document.pdf',
      size: 250_000,
      sha256: 'abc',
      extension: 'pdf',
      signatureOffset: 0,
      ...overrides.file,
    },
    raw: makeRaw(overrides.raw),
    access,
    openError: overrides.openError ?? null,
    passwordUsed: overrides.passwordUsed ?? false,
    document:
      access === 'opened' ? makeDocument({ pageCount: pages.length, ...overrides.document }) : null,
    pages,
    fonts: access === 'opened' ? (overrides.fonts ?? [makeFont()]) : [],
    textSample: overrides.textSample ?? null,
    analysis: {
      engineVersion: 'test',
      analyzedAt: '2026-06-01T12:00:00.000Z',
      durationMs: 10,
      pageLimits: { text: 500, content: 200 },
      interruptedAtPage: null,
      ...overrides.analysis,
    },
  };
}
