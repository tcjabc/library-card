import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLOURS_KEY, SHAPES_KEY } from '../../../staircase/coverColour';
import { cachedCoverLook, forgetCoverColours } from '../../../staircase/coverCache';
import {
  cellWidth,
  centreRow,
  coverBox,
  DEFAULT_ASPECT,
  preloadRows,
  rowCount,
  sameWindow,
  shelfColumns,
  shelfWindow,
  travelOf,
} from '../shelfLayout';

// 1.40.0: the cover shelf. Covers stand in rows on planks, as tall as the row; the rows are all
// one height, so the rows near the screen are a division (no measuring row by row).

describe('shelfColumns / cellWidth', () => {
  it('upright: the probe cell is a third of the row, so exactly three across', () => {
    const width = 358;
    const gap = 16;
    const cell = (width - 2 * gap) / 3;
    expect(shelfColumns(width, cell, gap)).toBe(3);
    expect(cellWidth(width, 3, gap)).toBeCloseTo(cell, 6);
  });

  it('landscape at 1280×620: 198 px covers (132 px wide) give eight across', () => {
    // The page's row width there (1280 less the page padding and the plank overhang).
    expect(shelfColumns(1216, 132, 16)).toBe(8);
    expect(shelfColumns(912, 132, 16)).toBe(6);
  });

  it('always at least one; nothing measured yet gives one', () => {
    expect(shelfColumns(100, 132, 16)).toBe(1);
    expect(shelfColumns(0, 132, 16)).toBe(1);
    expect(shelfColumns(800, 0, 16)).toBe(1);
  });
});

describe('coverBox', () => {
  it('a book-shaped cover is as tall as the row, and its own width', () => {
    expect(coverBox(2 / 3, 140, 198)).toEqual({ width: 132, height: 198 });
    expect(coverBox(0.5, 140, 198)).toEqual({ width: 99, height: 198 });
  });

  it('a wide cover is as wide as its cell, shorter, still on the plank', () => {
    const box = coverBox(1.25, 140, 198);
    expect(box.width).toBe(140);
    expect(box.height).toBeCloseTo(112, 6);
  });

  it('an unknown shape is the cover area’s (2:3)', () => {
    expect(coverBox(null, 140, 198)).toEqual(coverBox(DEFAULT_ASPECT, 140, 198));
    expect(coverBox(Number.NaN, 140, 198)).toEqual(coverBox(DEFAULT_ASPECT, 140, 198));
    expect(coverBox(0, 140, 198)).toEqual(coverBox(DEFAULT_ASPECT, 140, 198));
  });

  it('never wider than the cell, nor bigger than nothing', () => {
    expect(coverBox(5, 100, 198).width).toBe(100);
    expect(coverBox(2 / 3, 0, 198)).toEqual({ width: 0, height: 0 });
  });
});

describe('rowCount / shelfWindow', () => {
  it('counts rows', () => {
    expect(rowCount(0, 3)).toBe(0);
    expect(rowCount(155, 3)).toBe(52);
    expect(rowCount(155, 8)).toBe(20);
    expect(rowCount(5, 0)).toBe(5);
  });

  it('keeps the rows within the overscan of the screen, with padding for the rest', () => {
    // 100 rows of 250 px, the screen 600 px tall, 1000 px down the shelf, 500 px overscan.
    const w = shelfWindow(100, 250, 1000, 600, 500);
    expect(w).toEqual({ start: 2, end: 9, padTop: 500, padBottom: 91 * 250 });
  });

  it('starts at the top while the shelf is still below the screen’s top', () => {
    expect(shelfWindow(100, 250, -300, 600, 500)).toMatchObject({ start: 0, padTop: 0, end: 4 });
  });

  it('at the bottom: the last rows, no bottom padding', () => {
    const w = shelfWindow(10, 250, 5000, 600, 500);
    expect(w).toEqual({ start: 9, end: 10, padTop: 9 * 250, padBottom: 0 });
  });

  it('the padding and the rows add up to the whole shelf wherever it is scrolled', () => {
    for (const top of [-500, 0, 333, 4000, 12000, 30000]) {
      const w = shelfWindow(52, 262, top, 760);
      expect(w.padTop + (w.end - w.start) * 262 + w.padBottom).toBe(52 * 262);
      expect(w.end).toBeGreaterThan(w.start);
    }
  });

  it('every row before a row has been measured', () => {
    expect(shelfWindow(7, 0, 0, 600)).toEqual({ start: 0, end: 7, padTop: 0, padBottom: 0 });
    expect(shelfWindow(0, 250, 0, 600)).toEqual({ start: 0, end: 0, padTop: 0, padBottom: 0 });
  });

  it('compares windows', () => {
    expect(sameWindow(shelfWindow(10, 250, 0, 600), shelfWindow(10, 250, 10, 600))).toBe(true);
    expect(sameWindow(shelfWindow(10, 250, 0, 600), shelfWindow(10, 250, 2000, 600))).toBe(false);
  });
});

describe('fetching covers ahead', () => {
  it('knows which way the shelf scrolls', () => {
    expect(travelOf(100, 300)).toBe(1);
    expect(travelOf(300, 100)).toBe(-1);
    expect(travelOf(100, 100.2)).toBe(0);
  });

  it('the row in the middle of the screen', () => {
    expect(centreRow(250, 1000, 600, 100)).toBe(5);
    expect(centreRow(250, -2000, 600, 100)).toBe(0);
    expect(centreRow(250, 1e6, 600, 100)).toBe(99);
    expect(centreRow(0, 0, 600, 100)).toBe(0);
  });

  it('rows beyond the window, nearest the screen’s middle first; at rest and going down, the rows below first', () => {
    const win = { start: 2, end: 9 };
    expect(preloadRows(win, 100, 5, 0, 3)).toEqual([9, 1, 10, 0, 11]);
    expect(preloadRows(win, 100, 5, 1, 3)).toEqual([9, 1, 10, 0, 11]);
  });

  it('scrolling up: the rows above first', () => {
    expect(preloadRows({ start: 20, end: 27 }, 100, 23, -1, 2)).toEqual([19, 27, 18, 28]);
  });

  it('nothing beyond the shelf’s ends, nothing already on the page', () => {
    expect(preloadRows({ start: 0, end: 5 }, 5, 2, 1, 6)).toEqual([]);
    expect(preloadRows({ start: 0, end: 4 }, 6, 2, 1, 6)).toEqual([4, 5]);
  });
});

describe('cachedCoverLook (the Bookstack’s caches, read only)', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: () => {
        throw new Error('the shelf never writes the caches');
      },
    });
    forgetCoverColours();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    forgetCoverColours();
  });

  const OL = 'https://covers.openlibrary.org/b/isbn/9780140328721-M.jpg';

  it('a cover’s colour and shape, when this device has them', () => {
    store.set(COLOURS_KEY, JSON.stringify({ v: 1, colours: [[`url:${OL}`, '#C82832']] }));
    store.set(SHAPES_KEY, JSON.stringify({ v: 1, shapes: [[`url:${OL}`, 0.66]] }));
    expect(cachedCoverLook(OL)).toEqual({ colour: '#c82832', aspect: 0.66 });
  });

  it('nothing for an unknown cover, a cover with no usable colour, a photo or no cover', () => {
    store.set(COLOURS_KEY, JSON.stringify({ v: 1, colours: [[`url:${OL}`, '']] }));
    expect(cachedCoverLook(OL)).toEqual({ colour: null, aspect: null });
    expect(cachedCoverLook('https://covers.openlibrary.org/b/isbn/1-M.jpg')).toEqual({ colour: null, aspect: null });
    expect(cachedCoverLook('blob:https://app/1234')).toEqual({ colour: null, aspect: null });
    expect(cachedCoverLook(null)).toEqual({ colour: null, aspect: null });
  });

  it('no storage: nothing, and no error', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    forgetCoverColours();
    expect(cachedCoverLook(OL)).toEqual({ colour: null, aspect: null });
  });
});
