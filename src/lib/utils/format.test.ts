import { describe, expect, it } from 'vitest';
import { formatBytes, formatPageList, formatPages, ofPages, plural } from './format';

const normalize = (text: string) => text.replace(/[  ]/g, ' ');

describe('format', () => {
  it('formate les tailles en unités françaises', () => {
    expect(normalize(formatBytes(0))).toBe('0 o');
    expect(normalize(formatBytes(1536))).toBe('1,5 Ko');
    expect(normalize(formatBytes(5 * 1024 * 1024))).toBe('5 Mo');
  });

  it('accorde le pluriel à la française', () => {
    expect(normalize(plural(0, 'page'))).toBe('0 page');
    expect(normalize(plural(1, 'page'))).toBe('1 page');
    expect(normalize(plural(2, 'page'))).toBe('2 pages');
    expect(normalize(plural(3, 'fichier joint', 'fichiers joints'))).toBe('3 fichiers joints');
  });

  it('compresse les listes de pages en plages', () => {
    expect(formatPageList([3])).toBe('3');
    expect(formatPageList([1, 2])).toBe('1, 2');
    expect(formatPageList([5, 1, 2, 3, 8, 9, 12])).toBe('1–3, 5, 8, 9 et 12');
    expect(formatPages([4])).toBe('page 4');
    expect(formatPages([4, 6])).toBe('pages 4 et 6');
    expect(ofPages([2])).toBe('de la page 2');
    expect(ofPages([2, 3, 4])).toBe('des pages 2–4');
  });
});
