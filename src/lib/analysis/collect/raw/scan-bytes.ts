import { AnalysisError } from '../../errors';
import type { RawEncryption, RawFacts, RawMarker } from '../../types';

/**
 * Lecture directe des octets du fichier, sans pdf.js.
 *
 * Un mini-tokenizer parcourt le fichier en ignorant les données des flux, les chaînes et les
 * commentaires, et compte les noms PDF sensibles. C'est une heuristique : les objets compressés
 * dans des flux d'objets (/ObjStm) sont invisibles ici, d'où le croisement avec pdf.js dans les checks.
 */

const SENSITIVE_NAMES = new Map<string, RawMarker>([
  ['JavaScript', 'javascript'],
  ['JS', 'javascript'],
  ['Launch', 'launch'],
  ['EmbeddedFile', 'embeddedFile'],
  ['OpenAction', 'openAction'],
  ['AA', 'additionalActions'],
  ['RichMedia', 'richMedia'],
  ['SubmitForm', 'submitForm'],
  ['ImportData', 'importData'],
  ['GoToR', 'goToRemote'],
  ['GoToE', 'goToRemote'],
  ['XFA', 'xfa'],
  ['Encrypt', 'encrypt'],
  ['ObjStm', 'objectStream'],
  ['URI', 'uri'],
]);

/** Noms dont l'obfuscation (#xx) est un signal de dissimulation. */
const OBFUSCATION_SENSITIVE = new Set<RawMarker>([
  'javascript',
  'launch',
  'embeddedFile',
  'openAction',
  'additionalActions',
  'richMedia',
  'submitForm',
  'importData',
  'uri',
]);

const MAX_NAME_LENGTH = 127;
const MAX_LITERAL_STRING = 1024 * 1024;
const HEADER_SEARCH_LIMIT = 1024;
const STARTXREF_SEARCH_WINDOW = 64 * 1024;

const Byte = {
  Nul: 0x00,
  Tab: 0x09,
  Lf: 0x0a,
  Ff: 0x0c,
  Cr: 0x0d,
  Space: 0x20,
  Percent: 0x25,
  ParenOpen: 0x28,
  ParenClose: 0x29,
  Slash: 0x2f,
  Lt: 0x3c,
  Gt: 0x3e,
  UpperR: 0x52,
  Backslash: 0x5c,
  LowerS: 0x73,
} as const;

const WHITESPACE = new Uint8Array(256);
for (const b of [Byte.Nul, Byte.Tab, Byte.Lf, Byte.Ff, Byte.Cr, Byte.Space]) WHITESPACE[b] = 1;

const REGULAR = new Uint8Array(256).fill(1);
for (const b of [Byte.Nul, Byte.Tab, Byte.Lf, Byte.Ff, Byte.Cr, Byte.Space]) REGULAR[b] = 0;
for (const c of '()<>[]{}/%') REGULAR[c.charCodeAt(0)] = 0;

const HEX = new Uint8Array(256);
for (const c of '0123456789abcdefABCDEF') HEX[c.charCodeAt(0)] = 1;

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

const PATTERNS = {
  header: ascii('%PDF-'),
  eof: ascii('%%EOF'),
  startxref: ascii('startxref'),
  xref: ascii('xref'),
  stream: ascii('stream'),
  endstream: ascii('endstream'),
  endobj: ascii('endobj'),
  linearized: ascii('/Linearized'),
};

/** Recherche d'une séquence d'octets, accélérée par l'indexOf natif sur le premier octet. */
export function indexOfSequence(
  bytes: Uint8Array,
  pattern: Uint8Array,
  from = 0,
  to = bytes.length,
): number {
  const first = pattern[0];
  if (first === undefined) return -1;
  const last = to - pattern.length;
  let i = bytes.indexOf(first, from);
  while (i !== -1 && i <= last) {
    let k = 1;
    while (k < pattern.length && bytes[i + k] === pattern[k]) k++;
    if (k === pattern.length) return i;
    i = bytes.indexOf(first, i + 1);
  }
  return -1;
}

function lastIndexOfSequence(bytes: Uint8Array, pattern: Uint8Array, from: number): number {
  for (let i = bytes.length - pattern.length; i >= from; i--) {
    let k = 0;
    while (k < pattern.length && bytes[i + k] === pattern[k]) k++;
    if (k === pattern.length) return i;
  }
  return -1;
}

function latin1(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  const stop = Math.min(end, bytes.length);
  for (let i = start; i < stop; i++) out += String.fromCharCode(bytes[i] ?? 0);
  return out;
}

function skipWhitespace(bytes: Uint8Array, i: number): number {
  while (i < bytes.length && WHITESPACE[bytes[i] ?? 0]) i++;
  return i;
}

function readInteger(bytes: Uint8Array, i: number): { value: number; end: number } | null {
  let j = i;
  while (j < bytes.length && (bytes[j] ?? 0) >= 0x30 && (bytes[j] ?? 0) <= 0x39) j++;
  if (j === i || j - i > 15) return null;
  return { value: Number(latin1(bytes, i, j)), end: j };
}

function skipLiteralString(bytes: Uint8Array, i: number): number {
  let depth = 0;
  const limit = Math.min(bytes.length, i + MAX_LITERAL_STRING);
  for (let j = i; j < limit; j++) {
    const c = bytes[j];
    if (c === Byte.Backslash) {
      j++;
    } else if (c === Byte.ParenOpen) {
      depth++;
    } else if (c === Byte.ParenClose) {
      depth--;
      if (depth === 0) return j + 1;
    }
  }
  // Chaîne non terminée : on n'avale pas le reste du fichier.
  return i + 1;
}

function skipHexString(bytes: Uint8Array, i: number): number {
  for (let j = i + 1; j < bytes.length; j++) {
    const c = bytes[j] ?? 0;
    if (c === Byte.Gt) return j + 1;
    if (!HEX[c] && !WHITESPACE[c]) return i + 1;
  }
  return i + 1;
}

function decodeName(raw: string): string {
  return raw.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

function emptyMarkers(): Record<RawMarker, number> {
  return {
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
  };
}

interface EncryptLocation {
  objectNumber?: number;
  generation?: number;
  inlineOffset?: number;
}

function readEncryptLocation(bytes: Uint8Array, afterName: number): EncryptLocation | null {
  let i = skipWhitespace(bytes, afterName);
  if (bytes[i] === Byte.Lt && bytes[i + 1] === Byte.Lt) return { inlineOffset: i };
  const objectNumber = readInteger(bytes, i);
  if (!objectNumber) return null;
  i = skipWhitespace(bytes, objectNumber.end);
  const generation = readInteger(bytes, i);
  if (!generation) return null;
  i = skipWhitespace(bytes, generation.end);
  if (bytes[i] !== Byte.UpperR) return null;
  return { objectNumber: objectNumber.value, generation: generation.value };
}

function findObjectStart(bytes: Uint8Array, objectNumber: number, generation: number): number {
  const pattern = ascii(`${objectNumber} ${generation} obj`);
  let from = 0;
  for (;;) {
    const index = indexOfSequence(bytes, pattern, from);
    if (index === -1) return -1;
    const previous = bytes[index - 1];
    if (index === 0 || (previous !== undefined && !REGULAR[previous])) return index;
    from = index + 1;
  }
}

function parseEncryption(bytes: Uint8Array, location: EncryptLocation): RawEncryption | null {
  let start = location.inlineOffset ?? -1;
  if (start === -1 && location.objectNumber !== undefined) {
    start = findObjectStart(bytes, location.objectNumber, location.generation ?? 0);
  }
  if (start === -1) return null;
  const endobj = indexOfSequence(
    bytes,
    PATTERNS.endobj,
    start,
    Math.min(bytes.length, start + 8192),
  );
  const text = latin1(bytes, start, endobj === -1 ? start + 4096 : endobj);

  const number = (regex: RegExp): number | null => {
    const match = regex.exec(text);
    return match?.[1] ? Number(match[1]) : null;
  };
  const length = number(/\/Length\s+(\d+)/);
  return {
    version: number(/\/V\s+(\d+)/),
    revision: number(/\/R\s+(\d+)/),
    keyLength: length === null ? null : length <= 32 ? length * 8 : length,
    cryptFilterMethod: /\/CFM\s*\/(\w+)/.exec(text)?.[1] ?? null,
  };
}

function validateStartxref(bytes: Uint8Array): boolean | null {
  const windowStart = Math.max(0, bytes.length - STARTXREF_SEARCH_WINDOW);
  const index = lastIndexOfSequence(bytes, PATTERNS.startxref, windowStart);
  if (index === -1) return null;
  const offset = readInteger(bytes, skipWhitespace(bytes, index + PATTERNS.startxref.length));
  if (!offset) return false;
  const target = offset.value;
  if (target <= 0 || target >= bytes.length) return false;
  const at = skipWhitespace(bytes, target);
  // Table classique (« xref ») ou flux de références (« N G obj »).
  if (indexOfSequence(bytes, PATTERNS.xref, at, at + PATTERNS.xref.length) === at) return true;
  const objectNumber = readInteger(bytes, at);
  if (!objectNumber) return false;
  const generation = readInteger(bytes, skipWhitespace(bytes, objectNumber.end));
  if (!generation) return false;
  const keyword = skipWhitespace(bytes, generation.end);
  return latin1(bytes, keyword, keyword + 3) === 'obj';
}

interface TokenizerState {
  markers: Record<RawMarker, number>;
  obfuscatedNameCount: number;
  encryptLocation: EncryptLocation | null;
}

/**
 * Parcourt les jetons du fichier. Générateur : la version asynchrone rend la main au navigateur
 * toutes les `yieldEvery` octets, sans dupliquer la logique de la version synchrone.
 */
function* tokenize(
  bytes: Uint8Array,
  state: TokenizerState,
  yieldEvery: number,
): Generator<number> {
  const length = bytes.length;
  let nextYield = yieldEvery;
  let i = 0;
  while (i < length) {
    if (i >= nextYield) {
      nextYield = i + yieldEvery;
      yield i;
    }
    const b = bytes[i] ?? 0;
    if (b === Byte.Percent) {
      while (i < length && bytes[i] !== Byte.Lf && bytes[i] !== Byte.Cr) i++;
      continue;
    }
    if (b === Byte.ParenOpen) {
      i = skipLiteralString(bytes, i);
      continue;
    }
    if (b === Byte.Lt) {
      i = bytes[i + 1] === Byte.Lt ? i + 2 : skipHexString(bytes, i);
      continue;
    }
    if (b === Byte.Slash) {
      const start = i + 1;
      let end = start;
      while (end < length && REGULAR[bytes[end] ?? 0]) end++;
      if (end - start <= MAX_NAME_LENGTH) {
        const raw = latin1(bytes, start, end);
        const obfuscated = raw.includes('#');
        const marker = SENSITIVE_NAMES.get(obfuscated ? decodeName(raw) : raw);
        if (marker) {
          state.markers[marker]++;
          if (obfuscated && OBFUSCATION_SENSITIVE.has(marker)) state.obfuscatedNameCount++;
          if (marker === 'encrypt' && !state.encryptLocation) {
            state.encryptLocation = readEncryptLocation(bytes, end);
          }
        }
      }
      i = end;
      continue;
    }
    if (
      b === Byte.LowerS &&
      (i === 0 || !REGULAR[bytes[i - 1] ?? 0]) &&
      indexOfSequence(bytes, PATTERNS.stream, i, i + PATTERNS.stream.length) === i
    ) {
      const next = bytes[i + PATTERNS.stream.length];
      if (next === Byte.Cr || next === Byte.Lf) {
        // Les données des flux sont sautées d'un bloc : rapide et sans faux positifs binaires.
        const end = indexOfSequence(bytes, PATTERNS.endstream, i + PATTERNS.stream.length);
        i = end === -1 ? length : end + PATTERNS.endstream.length;
        continue;
      }
    }
    i++;
  }
}

function finalize(bytes: Uint8Array, state: TokenizerState): RawFacts {
  const length = bytes.length;
  const headerOffset = indexOfSequence(
    bytes,
    PATTERNS.header,
    0,
    Math.min(length, HEADER_SEARCH_LIMIT),
  );
  const headerVersion =
    headerOffset === -1
      ? null
      : (/^\d\.\d/.exec(latin1(bytes, headerOffset + 5, headerOffset + 8))?.[0] ?? null);

  let eofMarkerCount = 0;
  let lastEof = -1;
  for (
    let i = indexOfSequence(bytes, PATTERNS.eof);
    i !== -1;
    i = indexOfSequence(bytes, PATTERNS.eof, i + 1)
  ) {
    eofMarkerCount++;
    lastEof = i;
  }
  let trailingByteCount = 0;
  if (lastEof !== -1) {
    for (let i = lastEof + PATTERNS.eof.length; i < length; i++) {
      if (!WHITESPACE[bytes[i] ?? 0]) trailingByteCount++;
    }
  }

  return {
    byteLength: length,
    headerVersion,
    headerOffset,
    eofMarkerCount,
    trailingByteCount,
    startxrefValid: validateStartxref(bytes),
    linearizationDictionary:
      indexOfSequence(bytes, PATTERNS.linearized, 0, Math.min(length, HEADER_SEARCH_LIMIT)) !== -1,
    markers: state.markers,
    obfuscatedNameCount: state.obfuscatedNameCount,
    encryption: state.encryptLocation ? parseEncryption(bytes, state.encryptLocation) : null,
  };
}

function initialState(): TokenizerState {
  return { markers: emptyMarkers(), obfuscatedNameCount: 0, encryptLocation: null };
}

export function scanBytes(bytes: Uint8Array): RawFacts {
  const state = initialState();
  for (const _ of tokenize(bytes, state, Number.POSITIVE_INFINITY)) {
    // Version synchrone : aucune pause.
  }
  return finalize(bytes, state);
}

const ASYNC_CHUNK_SIZE = 4 * 1024 * 1024;

/** Version asynchrone : rend la main au navigateur entre deux tranches pour garder l'interface fluide. */
export async function scanBytesAsync(
  bytes: Uint8Array,
  options: { signal?: AbortSignal; onProgress?: (ratio: number) => void } = {},
): Promise<RawFacts> {
  const state = initialState();
  for (const position of tokenize(bytes, state, ASYNC_CHUNK_SIZE)) {
    options.onProgress?.(position / bytes.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (options.signal?.aborted) throw new AnalysisError('aborted');
  }
  options.onProgress?.(1);
  return finalize(bytes, state);
}
