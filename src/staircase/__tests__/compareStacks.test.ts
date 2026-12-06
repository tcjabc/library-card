import { describe, expect, it } from 'vitest';
import {
  BOOK_SHARE,
  OVERVIEW_MAX_SLABS,
  SLAB_MAX_SHARE,
  compareStacks,
  overviewSlabs,
  slabLook,
  slabPicks,
  slabSize,
  viewItems,
} from '../compareStacks';
import { FAMILY, filterStack, stackPeriod } from '../stackFilter';
import { stackItems, type StackItem } from '../stackItems';

// The Bookstack's overview (src/staircase/compareStacks.ts): every stack side by side.

const zone = 'America/New_York';
const read = (reader_id: string, isbn: string, first_read_at: string) => ({ reader_id, isbn, first_read_at });
// listReaders' order (by name): Ada (a grown-up), Bo, Pip, Sam.
const readers = [
  { id: 'ada', avatar: '🦉' },
  { id: 'bo', avatar: '🐢' },
  { id: 'pip', avatar: '🦊' },
  { id: 'sam', avatar: '🐙' },
];
const build = (reads: ReturnType<typeof read>[]): StackItem[] =>
  stackItems(reads, readers, (isbn) => `Book ${isbn}`, { title: 'A book', avatar: '📖' });

const household = build([
  read('pip', '001', '2025-03-10T09:00:00.000Z'),
  read('bo', '002', '2025-12-31T11:30:00.000Z'),
  read('ada', '003', '2026-01-02T20:00:00.000Z'),
  read('pip', '004', '2026-02-14T08:00:00.000Z'),
  read('bo', '004', '2026-11-03T08:00:00.000Z'),
  read('pip', '005', '2026-11-20T08:00:00.000Z'),
  read('ada', '006', '2026-12-01T12:00:00.000Z'),
  // Someone no longer in the household (deleted readers aren't listed): only in the family's stack.
  read('gone', '007', '2026-12-02T12:00:00.000Z'),
]);
const today = '2026-12-06';
const all = stackPeriod('all', today);
const year = stackPeriod('year', today);
const month = stackPeriod('month', today);
const keys = (items: readonly StackItem[]) => items.map((i) => i.key);

describe('compareStacks: the family, then Me, then everyone else', () => {
  it('the family first, the signed-in reader next, the others in their usual order, grown-ups included', () => {
    const stacks = compareStacks(household, readers, 'pip', all, zone);
    expect(stacks.map((s) => s.who)).toEqual([FAMILY, 'pip', 'ada', 'bo', 'sam']);
    expect(stacks.map((s) => s.me)).toEqual([false, true, false, false, false]);
    expect(stacks.map((s) => s.items.length)).toEqual([8, 3, 2, 2, 0]);
  });

  it('a reader with no books in the period still has a stack (empty), so the row keeps its shape', () => {
    const stacks = compareStacks(household, readers, 'pip', month, zone);
    expect(stacks.map((s) => s.who)).toEqual([FAMILY, 'pip', 'ada', 'bo', 'sam']);
    expect(stacks.map((s) => s.items.length)).toEqual([2, 0, 1, 0, 0]);
  });

  it('only listed readers get a stack: a reader who is gone has none, their books stay in the family’s', () => {
    const stacks = compareStacks(household, readers, 'pip', all, zone);
    expect(stacks.some((s) => s.who === 'gone')).toBe(false);
    expect(keys(stacks[0].items)).toContain('gone|007');
  });

  it('no one signed in (or someone not listed): no "Me", everyone in order', () => {
    expect(compareStacks(household, readers, null, all, zone).map((s) => s.who)).toEqual([FAMILY, 'ada', 'bo', 'pip', 'sam']);
    expect(compareStacks(household, readers, 'stranger', all, zone).some((s) => s.me)).toBe(false);
  });

  it('every stack holds exactly what the 3D view shows for the same WHO and WHEN', () => {
    for (const period of [all, year, month]) {
      for (const stack of compareStacks(household, readers, 'bo', period, zone)) {
        expect(stack.items).toEqual(filterStack(household, stack.who, period, zone));
        expect(stack.items).toEqual(viewItems(household, stack.who, period, zone));
      }
    }
    // Each view is numbered on its own; the household's numbers are kept.
    const pip = compareStacks(household, readers, 'pip', year, zone)[1];
    expect(pip.items.map((i) => [i.step, i.householdStep])).toEqual([
      [1, 4],
      [2, 6],
    ]);
  });

  it('the readers’ colours are the pile’s own; the family has none', () => {
    const stacks = compareStacks(household, readers, 'pip', all, zone);
    expect(stacks[0].colour).toBe(0);
    for (const s of stacks.slice(1)) {
      const book = household.find((i) => i.readerId === s.who);
      if (book) expect(s.colour).toBe(book.readerColour);
      expect(s.colour).toBeGreaterThanOrEqual(1);
    }
  });

  it('an empty household: the family and every reader, all empty', () => {
    const stacks = compareStacks([], readers, 'pip', all, zone);
    expect(stacks.map((s) => s.who)).toEqual([FAMILY, 'pip', 'ada', 'bo', 'sam']);
    expect(stacks.every((s) => s.items.length === 0)).toBe(true);
    expect(overviewSlabs(stacks.map((s) => s.items.length))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('overviewSlabs: relative heights', () => {
  it('a short view: one slab per book', () => {
    expect(overviewSlabs([8, 3, 2, 0])).toEqual([8, 3, 2, 0]);
  });

  it('the tallest gets at most 40 slabs and the rest scale with it', () => {
    expect(OVERVIEW_MAX_SLABS).toBe(40);
    expect(overviewSlabs([400, 200, 100, 10])).toEqual([40, 20, 10, 1]);
    expect(overviewSlabs([1000, 999])).toEqual([40, 40]);
    expect(Math.max(...overviewSlabs([5000, 2]))).toBe(40);
  });

  it('a stack with books is never flat, a stack without one always is', () => {
    expect(overviewSlabs([1000, 1, 0])).toEqual([40, 1, 0]);
    expect(overviewSlabs([0, 0])).toEqual([0, 0]);
  });

  it('a bigger stack is never drawn shorter than a smaller one', () => {
    const counts = [0, 1, 2, 3, 7, 13, 26, 39, 40, 41, 77, 120, 500];
    const slabs = overviewSlabs(counts);
    for (let i = 1; i < slabs.length; i++) expect(slabs[i]).toBeGreaterThanOrEqual(slabs[i - 1]);
  });

  it('bad counts read as none', () => {
    expect(overviewSlabs([Number.NaN, -3, 4])).toEqual([0, 0, 4]);
  });
});

describe('slabPicks: which books the slabs show', () => {
  it('every book when there is room', () => {
    expect(slabPicks(4, 4)).toEqual([0, 1, 2, 3]);
  });

  it('spread over the whole stack, oldest at the bottom, newest on top', () => {
    const picks = slabPicks(400, 40);
    expect(picks).toHaveLength(40);
    expect(picks[0]).toBe(0);
    expect(picks[39]).toBe(399);
    for (let i = 1; i < picks.length; i++) expect(picks[i]).toBeGreaterThan(picks[i - 1]);
  });

  it('one slab is the newest book; none for none', () => {
    expect(slabPicks(9, 1)).toEqual([8]);
    expect(slabPicks(0, 3)).toEqual([]);
    expect(slabPicks(3, 0)).toEqual([]);
  });
});

describe('slabLook and slabSize: loosely misaligned, the same every time', () => {
  it('a book always lies the same way, and books differ', () => {
    const a = slabLook('home', 'pip|001');
    expect(slabLook('home', 'pip|001')).toEqual(a);
    const looks = ['pip|001', 'bo|002', 'ada|003', 'pip|004', 'bo|004'].map((k) => slabLook('home', k));
    expect(new Set(looks.map((l) => l.shift)).size).toBeGreaterThan(1);
    for (const l of looks) {
      expect(l.width).toBeGreaterThanOrEqual(0.78);
      expect(l.width).toBeLessThanOrEqual(1);
      expect(Math.abs(l.shift)).toBeLessThanOrEqual(0.07);
      expect(Math.abs(l.tilt)).toBeLessThanOrEqual(1.5);
    }
  });

  it('the tallest stack fits its area, and a short pile isn’t a tower', () => {
    const tall = slabSize(100, 300, 40);
    expect(tall.book).toBe(100 * BOOK_SHARE);
    expect(tall.thickness * 40).toBeLessThanOrEqual(300);
    const short = slabSize(100, 300, 2);
    expect(short.thickness).toBeCloseTo(100 * BOOK_SHARE * SLAB_MAX_SHARE);
    expect(slabSize(100, 0, 5).thickness).toBe(0);
  });

  it('books are never wider than the cap, however wide the column', () => {
    expect(slabSize(400, 300, 3, 88).book).toBe(88);
    expect(slabSize(400, 300, 3, 88).thickness).toBeCloseTo(88 * SLAB_MAX_SHARE);
    expect(slabSize(60, 300, 3, 88).book).toBe(60 * BOOK_SHARE);
  });
});
