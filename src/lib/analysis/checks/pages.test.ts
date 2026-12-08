import { describe, expect, it } from 'vitest';
import { makeFacts, makePage } from '@/test/factories';
import { pageChecks } from './pages';
import { plain, runCheck, severities } from './test-utils';

const run = (id: string, facts = makeFacts()) => runCheck(pageChecks, id, facts);

describe('pages', () => {
  it('compte les pages', () => {
    const facts = makeFacts({ pages: [makePage(1), makePage(2), makePage(3)] });
    const [count] = run('pages.count', facts);
    expect(count?.severity).toBe('info');
    expect(plain(count?.title)).toBe('3 pages');
    expect(severities(run('pages.count', makeFacts({ access: 'unreadable' })))).toEqual([
      'unverified',
    ]);
  });

  it('regroupe les formats et tient compte de la rotation', () => {
    const facts = makeFacts({
      pages: [makePage(1), makePage(2, { rotation: 90 }), makePage(3, { width: 612, height: 792 })],
    });
    expect(run('pages.sizes', facts)[0]?.details).toEqual([
      'A4 : pages 1, 2',
      'US Letter : page 3',
    ]);
    expect(run('pages.orientation', facts)[0]?.pages).toEqual([2]);
    expect(run('pages.rotation', facts)[0]?.pages).toEqual([2]);
  });

  it('ignore les pages illisibles pour les formats', () => {
    const facts = makeFacts({
      pages: [makePage(1), makePage(2, { readable: false, width: 0, height: 0 })],
    });
    expect(run('pages.sizes', facts)[0]?.message).toBe('Toutes les pages lues sont au format A4.');
  });
});
