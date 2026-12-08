/**
 * Convertit une date PDF (« D:YYYYMMDDHHmmSSOHH'mm' », ISO 32000 §7.9.4) en ISO 8601.
 * Retourne null si la valeur est absente ou illisible.
 */
export function parsePdfDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match =
    /^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:([Zz+-])(?:(\d{2})'?(\d{2})?'?)?)?/.exec(
      value.trim(),
    );
  if (!match) return null;

  const [, year, month = '01', day = '01', hour = '00', minute = '00', second = '00'] = match;
  const sign = match[7];
  const offsetHours = Number(match[8] ?? 0);
  const offsetMinutes = Number(match[9] ?? 0);

  const parts = [
    Number(year),
    Number(month),
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  ];
  const [y, mo, d, h, mi, s] = parts as [number, number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;

  let time = Date.UTC(y, mo - 1, d, h, mi, s);
  if (sign === '+' || sign === '-') {
    const offset = (offsetHours * 60 + offsetMinutes) * 60_000;
    time += sign === '+' ? -offset : offset;
  }
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
