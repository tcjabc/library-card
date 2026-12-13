import { describe, expect, it } from 'vitest';
import { strings } from '../../strings';
import {
  BOOK_SHARE,
  CANVAS_MAX_AREA,
  CANVAS_MAX_SIDE,
  STEP_MAX_SHARE,
  TILES_MAX_PIXELS,
  TILE_HEIGHT,
  compareStacks,
  overviewLayout,
  overviewScale,
  overviewScrollStart,
  overviewStep,
  overviewTiles,
  slabLook,
  tileSlabs,
  viewItems,
  type OverviewRoom,
} from '../compareStacks';
import { FAMILY, filterStack, stackPeriod } from '../stackFilter';
import { stackItems, type StackItem } from '../stackItems';

// The Bookstack's overview (src/staircase/compareStacks.ts): every stack side by side.

const zone = 'America/New_York';
/** A confirmed read (confirmed as it was made); these piles have no re-reads, so reader|isbn is a unique id. */
const read = (reader_id: string, isbn: string, read_at: string) => ({ id: `${reader_id}|${isbn}`, reader_id, isbn, read_at, confirmed_at: null });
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
    expect(overviewLayout(stacks.map((s) => s.items.length), 80, 600, room).heights).toEqual([0, 0, 0, 0, 0]);
  });
});

// The tokens' sizes: top --space-4, base --space-3, ground --stack-overview-ground (3.25rem),
// --stack-overview-book-max (5.5rem), --stack-overview-step-min / -max (0.375rem / 1.25rem).
const room: OverviewRoom = { top: 16, base: 12, ground: 52, maxBook: 88, stepMin: 6, stepMax: 20 };
/** The pile area of a view `view` px tall: what the tallest stack fills. */
const areaOf = (view: number) => view - room.top - room.base - room.ground;

describe('overviewLayout: proportional, uncapped heights', () => {
  it('a stack with any books is at least one step tall; none is a flat base', () => {
    const layout = overviewLayout([1000, 1, 0], 80, 600, room);
    expect(layout.heights[1]).toBe(layout.step);
    expect(layout.heights[1]).toBeGreaterThanOrEqual(room.stepMin);
    expect(layout.heights[2]).toBe(0);
    for (const counts of [[1], [1, 0], [3, 1, 0, 2]]) {
      const l = overviewLayout(counts, 60, 500, room);
      counts.forEach((n, i) => (n > 0 ? expect(l.heights[i]).toBeGreaterThanOrEqual(room.stepMin) : expect(l.heights[i]).toBe(0)));
    }
  });

  it('heights are exactly count × step, one step for every stack', () => {
    const counts = [72, 29, 31, 12, 1, 0];
    const layout = overviewLayout(counts, 57, 640, room);
    expect(layout.heights).toEqual(counts.map((n) => n * layout.step));
    // So they compare directly: the family's stack is the sum of the readers' when they are.
    expect(layout.heights[0]).toBeCloseTo(layout.heights[1] + layout.heights[2] + layout.heights[3]);
  });

  it('no cap: 5,000 books are 5,000 slabs, 5,000 × the smallest step tall, and the drawing scrolls', () => {
    const layout = overviewLayout([5000, 2, 0], 120, 700, room);
    expect(layout.step).toBe(room.stepMin);
    expect(layout.heights[0]).toBe(5000 * room.stepMin);
    expect(layout.height).toBe(room.top + 5000 * room.stepMin + room.base + room.ground);
    expect(layout.height).toBeGreaterThan(700);
    expect(layout.base).toBe(layout.height - room.base - room.ground);
  });

  it('when the tallest fits, the step grows to fill the area, up to the largest step', () => {
    const fill = overviewLayout([60, 20], 120, 700, room);
    expect(fill.step).toBeCloseTo(areaOf(700) / 60);
    expect(fill.heights[0]).toBeCloseTo(areaOf(700));
    expect(fill.height).toBe(700); // no scroll
    const few = overviewLayout([3, 1], 120, 700, room);
    // 3 books don't make a tower: the largest step, or a fifth of the (88px) book if that's less.
    expect(few.step).toBeCloseTo(Math.min(room.stepMax, room.maxBook * STEP_MAX_SHARE));
    expect(overviewLayout([3], 200, 700, { ...room, maxBook: 200 }).step).toBe(room.stepMax);
    expect(few.height).toBe(700);
  });

  it('when it doesn’t fit, the step stays at the smallest and the drawing is taller than the view', () => {
    const tall = overviewLayout([150, 40], 120, 700, room); // 616 / 150 ≈ 4.1 px: too thin
    expect(tall.step).toBe(room.stepMin);
    expect(tall.height).toBe(room.top + 150 * room.stepMin + room.base + room.ground);
    expect(tall.height).toBeGreaterThan(700);
  });

  it('a step is at most a fifth of the book width; in very narrow columns the smallest step wins', () => {
    const wide = overviewLayout([2], 400, 700, room);
    expect(wide.book).toBe(room.maxBook);
    expect(wide.step).toBeCloseTo(Math.min(room.stepMax, room.maxBook * STEP_MAX_SHARE));
    const narrow = overviewLayout([2], 38, 700, room); // 9 stacks on a 360px phone
    expect(narrow.book).toBeCloseTo(38 * BOOK_SHARE);
    expect(narrow.step).toBe(room.stepMin);
  });

  it('a bigger stack is never drawn shorter than a smaller one', () => {
    const counts = [0, 1, 2, 3, 7, 13, 26, 39, 40, 41, 77, 120, 500];
    const { heights } = overviewLayout(counts, 30, 500, room);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1]);
  });

  it('bad counts read as none; an empty view or a zero size stays sane', () => {
    expect(overviewLayout([Number.NaN, -3, 4], 80, 600, room).heights.slice(0, 2)).toEqual([0, 0]);
    const empty = overviewLayout([], 80, 600, room);
    expect(empty.heights).toEqual([]);
    expect(empty.height).toBe(600);
    expect(overviewStep(0, 10, 50, 6, 20)).toBe(6);
    expect(overviewStep(500, 0, 50, 6, 20)).toBe(10);
  });
});

describe('overviewScrollStart: the overview opens at the ground', () => {
  it('scrolled to the bottom of a tall drawing, at 0 when it fits', () => {
    const layout = overviewLayout([150, 40], 120, 700, room);
    expect(overviewScrollStart(layout.height, 700)).toBe(layout.height - 700);
    expect(overviewScrollStart(700, 700)).toBe(0);
    expect(overviewScrollStart(500, 700)).toBe(0);
  });

  it('keeps its distance from the ground when the size changes, never past either end', () => {
    expect(overviewScrollStart(2000, 700, 300)).toBe(1000);
    expect(overviewScrollStart(2000, 700, 5000)).toBe(0);
    expect(overviewScrollStart(2000, 700, -10)).toBe(1300);
  });
});

describe('overviewTiles and tileSlabs: every slab drawn, no canvas past the limits', () => {
  it('tiles of TILE_HEIGHT top to bottom with no gaps, every one under the limits at scale 2', () => {
    for (const [width, height] of [
      [360, 30000],
      [390, 900],
      [1280, 50000],
      [4000, 9000],
    ]) {
      const tiles = overviewTiles(width, height, 2);
      expect(tiles[0].top).toBe(0);
      for (let i = 1; i < tiles.length; i++) expect(tiles[i].top).toBe(tiles[i - 1].top + tiles[i - 1].height);
      const last = tiles[tiles.length - 1];
      expect(last.top + last.height).toBe(height);
      for (const t of tiles) {
        expect(t.height).toBeLessThanOrEqual(TILE_HEIGHT);
        expect(t.height * 2).toBeLessThanOrEqual(CANVAS_MAX_SIDE);
        expect(Math.ceil(width * 2) * Math.ceil(t.height * 2)).toBeLessThanOrEqual(CANVAS_MAX_AREA);
      }
    }
    expect(overviewTiles(360, 30000, 2)).toHaveLength(Math.ceil(30000 / TILE_HEIGHT));
    expect(overviewTiles(360, 0, 2)).toEqual([]);
  });

  it('every slab of every stack lands in a tile', () => {
    const counts = [5000, 1234, 1, 0];
    const layout = overviewLayout(counts, 80, 700, room);
    const tiles = overviewTiles(360, layout.height, 2);
    expect(tiles.length).toBeGreaterThan(1);
    counts.forEach((n) => {
      const seen = new Uint8Array(n);
      for (const tile of tiles) {
        const [from, to] = tileSlabs(tile, layout.base, layout.step, n, layout.step);
        for (let j = from; j < to; j++) seen[j] = 1;
        // A tile's slabs really are near it (the drawing stays small).
        if (to > from) {
          expect(layout.base - to * layout.step).toBeLessThan(tile.top + tile.height + 3 * layout.step);
          expect(layout.base - from * layout.step).toBeGreaterThan(tile.top - 3 * layout.step);
        }
      }
      expect(seen.every((v) => v === 1)).toBe(true);
    });
    expect(tileSlabs({ top: 0, height: 100 }, 50, 6, 0, 6)).toEqual([0, 0]);
  });

  it('scale 2 (the most) unless the whole drawing would be too big, then 1', () => {
    expect(overviewScale(3, 390, 800)).toBe(2);
    expect(overviewScale(1.5, 390, 800)).toBe(1.5);
    expect(overviewScale(0.5, 390, 800)).toBe(1);
    expect(overviewScale(Number.NaN, 390, 800)).toBe(1);
    expect(overviewScale(2, 390, 30000)).toBe(1); // 46.8M px at 2: too big
    expect(390 * 30000 * 4).toBeGreaterThan(TILES_MAX_PIXELS);
  });
});

describe('the overview’s words', () => {
  const t = strings.staircase;

  it('the header’s mode button: "All stacks" to the overview, "One stack" back, short enough for one line', () => {
    expect(t.overviewOpen).toBe('All stacks');
    expect(t.overviewClose).toBe('One stack');
    for (const words of [t.overviewOpen, t.overviewClose]) expect(words.length).toBeLessThanOrEqual(10);
    // Screen readers hear the longer names, unchanged.
    expect(t.overviewOpenLabel).toBe('All stacks, side by side');
    expect(t.overviewCloseLabel).toBe('Back to the stack');
    expect(Object.values(t)).not.toContain('Back to stack');
  });

  it('the family’s stack has an avatar for narrow columns, as readers do', () => {
    expect(t.overviewFamilyAvatar).toBeTruthy();
    expect(t.overviewFamilyAvatar).not.toBe(t.stackNoAvatar);
  });
});

describe('slabLook: loosely misaligned, the same every time', () => {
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
});
