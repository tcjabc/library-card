import { describe, expect, it } from 'vitest';
import { stackItems, type StackRead } from '../../../staircase/stackItems';
import { byMonth, loadMyStack, lying, readDay } from '../myStack';
import type { DataStore } from '../../../data';

const read = (id: string, isbn: string, read_at: string): StackRead => ({ id, reader_id: 'mum', isbn, read_at });
const items = (reads: StackRead[]) => stackItems(reads, [{ id: 'mum', avatar: '🙂' }], (isbn) => `Book ${isbn}`, { title: 'A book', avatar: '📖' });

describe('byMonth', () => {
  it('groups the reads newest first, naming the year only when it is another one', () => {
    const groups = byMonth(
      items([read('a', '1', '2025-11-02T10:00:00Z'), read('b', '2', '2026-11-02T10:00:00Z'), read('c', '3', '2026-12-01T10:00:00Z'), read('d', '1', '2026-12-05T10:00:00Z')]),
      'UTC',
      '2026-12-27',
      'en',
    );
    expect(groups.map((g) => [g.label, g.current, g.items.map((i) => i.key)])).toEqual([
      ['Dec', true, ['d', 'c']],
      ['Nov', false, ['b']],
      ['Nov 2025', false, ['a']],
    ]);
    expect(groups[0].items[0].readNumber).toBe(2);
  });

  it('uses the household’s zone, and copes with no reads and a date it can’t read', () => {
    expect(byMonth([], 'UTC', '2026-12-27', 'en')).toEqual([]);
    expect(byMonth(items([read('a', '1', '2026-11-30T20:00:00Z')]), 'Asia/Taipei', '2026-12-27', 'en')[0].label).toBe('Dec');
    expect(byMonth(items([read('a', '1', 'nonsense')]), 'UTC', '2026-12-27', 'en')[0].items).toHaveLength(1);
    expect(readDay('2026-11-30T20:00:00Z', 'Asia/Taipei')).toContain('Dec');
  });
});

describe('lying', () => {
  it('gives a book the same size every time, inside the pile, thick enough to tap', () => {
    for (let i = 0; i < 300; i++) {
      const item = { key: `k${i}`, isbn: `978${i}` };
      const { height, length, inset } = lying(item);
      expect(lying(item)).toEqual({ height, length, inset });
      expect(height).toBeGreaterThanOrEqual(34);
      expect(height).toBeLessThanOrEqual(46);
      expect(inset).toBeGreaterThanOrEqual(0);
      expect(length + inset).toBeLessThanOrEqual(0.94);
    }
  });
});

describe('loadMyStack', () => {
  it('leaves out reads waiting for a check, and keeps re-reads', async () => {
    const store = {
      listReadEvents: async () => [
        { ...read('a', '1', '2026-12-01T10:00:00Z'), status: 'confirmed' },
        { ...read('b', '1', '2026-12-02T10:00:00Z') },
        { ...read('c', '2', '2026-12-03T10:00:00Z'), status: 'pending' },
      ],
      getBooks: async () => [{ isbn: '1', title: 'One', authors: [], cover_url: null }],
    } as unknown as DataStore;
    const { items: mine } = await loadMyStack(store, 'mum');
    expect(mine.map((i) => [i.key, i.title, i.readNumber])).toEqual([['a', 'One', 1], ['b', 'One', 2]]);
  });
});
