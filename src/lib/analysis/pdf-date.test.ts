import { describe, expect, it } from 'vitest';
import { parsePdfDate } from './pdf-date';

describe('parsePdfDate', () => {
  it('convertit une date complète avec fuseau horaire', () => {
    expect(parsePdfDate("D:20260315143000+01'00'")).toBe('2026-03-15T13:30:00.000Z');
    expect(parsePdfDate("D:20260315143000-05'30'")).toBe('2026-03-15T20:00:00.000Z');
  });

  it('accepte les formes abrégées et UTC', () => {
    expect(parsePdfDate('D:2026')).toBe('2026-01-01T00:00:00.000Z');
    expect(parsePdfDate('D:20260315143000Z')).toBe('2026-03-15T14:30:00.000Z');
    expect(parsePdfDate('20260315')).toBe('2026-03-15T00:00:00.000Z');
  });

  it('rejette les valeurs illisibles', () => {
    expect(parsePdfDate(null)).toBeNull();
    expect(parsePdfDate('')).toBeNull();
    expect(parsePdfDate('hier')).toBeNull();
    expect(parsePdfDate('D:20261345')).toBeNull();
  });
});
