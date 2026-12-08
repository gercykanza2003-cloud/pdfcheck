const LOCALE = 'fr-FR';
const NBSP = ' ';

const numberFormat = new Intl.NumberFormat(LOCALE);
const decimalFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long' });
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long', timeStyle: 'short' });

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Taille lisible en unités françaises (o, Ko, Mo, Go), base 1024. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return `0${NBSP}o`;
  if (bytes < 1024) return `${formatNumber(bytes)}${NBSP}o`;
  const units = ['Ko', 'Mo', 'Go'] as const;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${decimalFormat.format(value)}${NBSP}${units[unit]}`;
}

export function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

export function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dateTimeFormat.format(date);
}

/** Accord simple du français : 0 et 1 au singulier. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatNumber(count)}${NBSP}${count > 1 ? pluralForm : singular}`;
}

/** « 1–3, 5 et 8 » : compresse les numéros de pages consécutifs en plages. */
export function formatPageList(pages: readonly number[], maxSegments = 12): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const segments: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i] as number;
    let end = start;
    while (sorted[i + 1] === end + 1) {
      end++;
      i++;
    }
    segments.push(
      end === start ? `${start}` : end === start + 1 ? `${start}, ${end}` : `${start}–${end}`,
    );
  }
  if (segments.length > maxSegments) {
    return `${segments.slice(0, maxSegments).join(', ')}…`;
  }
  if (segments.length <= 1) return segments.join('');
  return `${segments.slice(0, -1).join(', ')} et ${segments.at(-1)}`;
}

/** « page 3 » ou « pages 1–3 et 7 ». */
export function formatPages(pages: readonly number[]): string {
  const unique = new Set(pages);
  return `${unique.size > 1 ? 'pages' : 'page'} ${formatPageList(pages)}`;
}

export function formatList(items: readonly string[]): string {
  return new Intl.ListFormat(LOCALE, { style: 'long', type: 'conjunction' }).format(items);
}

const POINTS_PER_MM = 72 / 25.4;

export function pointsToMillimeters(points: number): number {
  return Math.round(points / POINTS_PER_MM);
}

/** Domaine d'une URL, sans « www. ». */
export function urlDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/** « de la page 3 » ou « des pages 1–3 et 7 ». */
export function ofPages(pages: readonly number[]): string {
  const unique = new Set(pages);
  return `${unique.size > 1 ? 'des pages' : 'de la page'} ${formatPageList(pages)}`;
}
