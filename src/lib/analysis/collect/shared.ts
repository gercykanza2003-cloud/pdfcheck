/** Utilitaires partagés par les collecteurs (aucune dépendance à PDF.js). */
export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

/** Chaîne non vide nettoyée (caractères de contrôle et espaces superflus retirés). */
export function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 0 ? text : null;
}

/** PDF.js renvoie selon les API un Map, un objet ou un tableau : on normalise en entrées. */
export function entriesOf(value: unknown): Array<[string, unknown]> {
  if (value instanceof Map) return [...value.entries()].map(([key, item]) => [String(key), item]);
  if (Array.isArray(value)) return value.map((item, index) => [String(index), item]);
  if (isRecord(value)) return Object.entries(value);
  return [];
}

export function uniqueLimited<T>(items: Iterable<T>, max: number): T[] {
  const result: T[] = [];
  const seen = new Set<T>();
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    if (result.length >= max) break;
  }
  return result;
}
