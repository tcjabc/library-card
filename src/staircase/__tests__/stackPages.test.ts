import { describe, expect, it } from 'vitest';
import { FAMILY, filterStack, stackPeriod } from '../stackFilter';
import { stackItems } from '../stackItems';
import { LANDMARKS, PAGES_PER_CM, heightText, landmarkPassed, landmarkText, pagesTotal, pagesTotalText } from '../stackPages';

const pages: Record<string, number | null> = { a: 32, b: 100, c: null };
const read = (id: string, reader_id: string, isbn: string, read_at: string) => ({ id, reader_id, isbn, read_at });
const pile = stackItems(
  [
    read('1', 'ada', 'a', '2026-01-05T10:00:00Z'),
    read('2', 'ada', 'a', '2026-12-05T10:00:00Z'), // a re-read
    read('3', 'ben', 'b', '2026-12-06T10:00:00Z'),
    read('4', 'ben', 'c', '2025-12-06T10:00:00Z'), // no count
  ],
  [],
  (isbn) => isbn,
  { title: '', avatar: '' },
  undefined,
  (isbn) => pages[isbn],
);

describe('pages in a Bookstack', () => {
  it('counts a re-read again, says "at least" when a book has no count, and follows the reader and period', () => {
    const shown = (who: string, when: 'all' | 'year' | 'month') => pagesTotal(filterStack(pile, who, stackPeriod(when, '2026-12-28'), 'UTC'));
    expect(shown(FAMILY, 'all')).toEqual({ pages: 164, atLeast: true });
    expect(shown(FAMILY, 'year')).toEqual({ pages: 164, atLeast: false });
    expect(shown(FAMILY, 'month')).toEqual({ pages: 132, atLeast: false });
    expect(shown('ada', 'all')).toEqual({ pages: 64, atLeast: false });
    expect(shown('ben', 'all')).toEqual({ pages: 100, atLeast: true });
  });

  it('leaves pages out when no book on show has a count, or there are no books', () => {
    expect(pagesTotal([{ pages: null }, {}])).toBeNull();
    expect(pagesTotal([])).toBeNull();
  });

  it('says it in words', () => {
    expect(pagesTotalText({ pages: 6850, atLeast: false })).toBe('6,850 pages');
    expect(pagesTotalText({ pages: 6850, atLeast: true })).toBe('at least 6,850 pages');
    expect(pagesTotalText({ pages: 1, atLeast: false })).toBe('1 page');
  });

  it('is as tall as 200 pages to a centimetre, never rounded past a landmark', () => {
    expect([199, 200, 6850, 19_999, 20_000, 39_999, 160_000].map(heightText)).toEqual([
      'less than 1 cm tall',
      'about 1 cm tall',
      'about 34 cm tall',
      'about 99 cm tall',
      'about 1 m tall',
      'about 1.9 m tall',
      'about 8 m tall',
    ]);
    expect(landmarkPassed(1999)).toBeNull();
    for (const l of LANDMARKS) expect(landmarkPassed(l.cm * PAGES_PER_CM)).toBe(l);
    expect(landmarkPassed(6850)?.name).toBe('ruler');
    expect(landmarkPassed(159_999)?.name).toBe('giraffe');
    expect(landmarkText(100)).toMatch(/mug yet/);
  });
});
