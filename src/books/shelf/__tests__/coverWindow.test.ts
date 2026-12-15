import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THICKEST, THICKNESS, THINNEST } from '../../../staircase/bookShapes';
import { bookDepth, DEPTH_ASPECT, fitOut, rowExtent, type BookBox, type ShelfView } from '../book3d';
import { falloffWeight, gapPush, leanKept, moves, pushAt, spacedMoves, WINDOW_REACH, windowOrder } from '../spineLayout';
import { backShift, leanAngle, NO_VARY, varyOf, type VaryTokens } from '../spineVary';

// The spine shelf's cover window and its spacing (1.49.0): the 3D books round the selected one
// never reach into each other, because the row keeps its flat books apart however they move and
// each 3D book is no wider than its flat book; the variation along the row.

/** A small seeded generator (the same rows every run). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

interface Row {
  lefts: number[];
  widths: number[];
  heights: number[];
}

/** A row of books THINNEST–THICKEST of `unit` px wide, some sets 2–4 times that, `gap` px apart; heights 0.84–1 of `tall`. */
function rowOf(n: number, unit: number, gap: number, tall: number, sets: number, random: () => number): Row {
  const widths: number[] = [];
  for (let i = 0; i < n; i++) {
    const set = random() < sets;
    widths.push(set ? unit * (2 + Math.floor(random() * 3)) : (unit * (THINNEST + (THICKEST - THINNEST) * random())) / THICKNESS);
  }
  const lefts: number[] = [];
  let x = 0;
  for (const w of widths) {
    lefts.push(x);
    x += w + gap;
  }
  return { lefts, widths, heights: widths.map(() => tall * (0.84 + 0.16 * random())) };
}

/** The tablet's and a phone's tokens on their side (theme.css): spine width, gap, select gap, grow, height. */
const SIZES = [
  { name: 'tablet', unit: 44, gap: 2, select: 6, grow: 0.21, tall: 240 },
  { name: 'phone', unit: 40, gap: 2, select: 4, grow: 0.105, tall: 200 },
];

/** The push and the spaced moves as SpineRow works them out at `position`. */
function spaced(row: Row, position: number, size: (typeof SIZES)[number], falloff = true) {
  const push = pushAt(position, row.widths, size.select, size.gap, size.grow, falloff ? falloffWeight(1) : 0);
  return spacedMoves(position, row.widths.length, falloff, push, size.grow, row.lefts, row.widths, size.gap / 4);
}

/** Each book's extent along the row as drawn at `position` (grown about its centre, moved). */
function extents(row: Row, position: number, size: (typeof SIZES)[number], falloff = true) {
  const at = new Map(spaced(row, position, size, falloff).map((s) => [s.index, s]));
  return row.widths.map((w, i) => {
    const s = at.get(i);
    const half = (w * (1 + size.grow * (s?.weight ?? 0))) / 2;
    const centre = row.lefts[i] + w / 2 + (s?.offset ?? 0);
    return { left: centre - half, right: centre + half };
  });
}

describe('the row keeps its books apart (spacedMoves)', () => {
  it('never lets two neighbours overlap, at any place along the row, thick beside thin, sets and all', () => {
    for (const size of SIZES) {
      for (const sets of [0, 0.15, 0.5]) {
        const random = seeded(7 + Math.round(sets * 100));
        const row = rowOf(40, size.unit, size.gap, size.tall, sets, random);
        let least = Infinity;
        for (let p = 0; p <= 39; p += 0.01) {
          for (const falloff of [true, false]) {
            const e = extents(row, p, size, falloff);
            for (let i = 1; i < e.length; i++) least = Math.min(least, e[i].left - e[i - 1].right);
          }
        }
        expect(least, `${size.name}, sets ${sets}`).toBeGreaterThanOrEqual(size.gap / 4 - 1e-6);
      }
    }
  });

  it('the flat row did overlap without it (why it is there): neighbours one and two grown past the row’s gap', () => {
    const size = SIZES[0];
    const row = rowOf(40, size.unit, size.gap, size.tall, 0.15, seeded(22));
    let least = Infinity;
    for (let p = 5; p <= 34; p += 0.05) {
      const middle = Math.round(p);
      const near = (row.widths[middle - 1] + row.widths[middle + 1]) / 2;
      const push = gapPush(size.select, size.gap, size.grow, row.widths[middle], near, falloffWeight(1));
      const m = new Map(moves(p, 40, true).map((x) => [x.index, x]));
      for (let i = 1; i < 40; i++) {
        const a = m.get(i - 1);
        const b = m.get(i);
        const right = row.lefts[i - 1] + row.widths[i - 1] / 2 + push * (a?.share ?? 0) + (row.widths[i - 1] * (1 + size.grow * (a?.weight ?? 0))) / 2;
        const left = row.lefts[i] + row.widths[i] / 2 + push * (b?.share ?? 0) - (row.widths[i] * (1 + size.grow * (b?.weight ?? 0))) / 2;
        least = Math.min(least, left - right);
      }
    }
    expect(least).toBeLessThan(0);
  });

  it('moves smoothly as the row moves: no jump as the middle passes from one book to the next', () => {
    for (const size of SIZES) {
      const row = rowOf(30, size.unit, size.gap, size.tall, 0.2, seeded(3));
      let previous = spaced(row, 4, size);
      let worst = 0;
      for (let p = 4.0005; p <= 25; p += 0.0005) {
        const now = spaced(row, p, size);
        const before = new Map(previous.map((s) => [s.index, s.offset]));
        const after = new Map(now.map((s) => [s.index, s.offset]));
        for (const i of new Set([...before.keys(), ...after.keys()])) worst = Math.max(worst, Math.abs((after.get(i) ?? 0) - (before.get(i) ?? 0)));
        previous = now;
      }
      expect(worst, size.name).toBeLessThan(0.5);
    }
  });

  it('changes nothing where the books already clear each other (the push as before)', () => {
    const lefts = Array.from({ length: 20 }, (_, i) => i * 60);
    const widths = lefts.map(() => 40);
    const push = 5;
    const plain = new Map(moves(10, 20, true).map((m) => [m.index, push * m.share]));
    for (const s of spacedMoves(10, 20, true, push, 0.1, lefts, widths, 0.5)) expect(s.offset, `book ${s.index}`).toBeCloseTo(plain.get(s.index) ?? 0, 6);
  });

  it('a long push runs out: books far from the middle never move', () => {
    const size = SIZES[0];
    const row = rowOf(80, size.unit, size.gap, size.tall, 0.5, seeded(11));
    const moved = spaced(row, 40, size).filter((s) => s.offset !== 0 || s.weight > 0);
    expect(Math.min(...moved.map((s) => s.index))).toBeGreaterThan(40 - 25);
    expect(Math.max(...moved.map((s) => s.index))).toBeLessThan(40 + 25);
  });
});

describe('the cover window', () => {
  it('is the selected book and up to three each side, nearest first, one-sided at the ends', () => {
    expect(windowOrder(10, 2, 30)).toEqual([10, 11, 9, 12, 8]);
    expect(windowOrder(0, 2, 30)).toEqual([0, 1, 2]);
    expect(windowOrder(29, 2, 30)).toEqual([29, 28, 27]);
    expect(windowOrder(10, 0, 30)).toEqual([10]);
    expect(windowOrder(10, 9, 30)).toHaveLength(1 + 2 * WINDOW_REACH);
    expect(windowOrder(-1, 2, 30)).toEqual([]);
    expect(windowOrder(0, 2, 1)).toEqual([0]);
  });

  it('its 3D books never reach into each other: each no wider than its flat book, the flat books apart', () => {
    const theme = readFileSync('src/theme.css', 'utf8');
    const list = (name: string) => (theme.match(new RegExp(`${name}: ([^;]+);`))?.[1] ?? '').split(/\s+/).map(Number);
    const pulls = list('--spine-window-pull');
    const tilts = list('--spine-window-tilt');
    expect(pulls).toHaveLength(WINDOW_REACH);
    expect(tilts).toHaveLength(WINDOW_REACH);
    for (const size of SIZES) {
      const random = seeded(5);
      const row = rowOf(30, size.unit, size.gap, size.tall, 0.25, random);
      const view: ShelfView = { width: 1000, height: size.tall * (1 + size.grow) + 40, angle: -40, perspective: 2240, eyeY: 60 };
      for (let selected = 0; selected < 30; selected++) {
        const at = new Map(spaced(row, selected, size).map((s) => [s.index, s]));
        const boxes = windowOrder(selected, WINDOW_REACH, 30).map((i) => {
          const rank = Math.abs(i - selected);
          const weight = falloffWeight(rank);
          const flat = { raise: 28 * weight, grow: size.grow * weight };
          const aspect = DEPTH_ASPECT[0] + (DEPTH_ASPECT[1] - DEPTH_ASPECT[0]) * random();
          const box: BookBox = { left: row.lefts[i] - 300 + (at.get(i)?.offset ?? 0), top: 40, width: row.widths[i], height: row.heights[i], depth: bookDepth(row.heights[i], aspect) };
          const look = { pull: rank === 0 ? 1 : pulls[rank - 1], tilt: rank === 0 ? 25 : tilts[rank - 1] };
          const { slid, out } = fitOut(view, box, flat, look, { top: 0, bottom: view.height + 200 });
          // Never grown past its flat book (the follow box's growth), slid or out.
          expect(slid.k).toBeLessThanOrEqual(1 + flat.grow + 1e-9);
          expect(out.k).toBeLessThanOrEqual(1 + flat.grow + 1e-9);
          // Its tip turns it about the row's own axis: along the row it is where it was.
          const e = rowExtent(box, out);
          const f = rowExtent(box, { y: 0, z: 0, k: 1 + flat.grow, tip: 0 });
          expect(e.left).toBeGreaterThanOrEqual(f.left - 1e-6);
          expect(e.right).toBeLessThanOrEqual(f.right + 1e-6);
          return { i, ...e };
        });
        boxes.sort((a, b) => a.i - b.i);
        for (let k = 1; k < boxes.length; k++) expect(boxes[k].left - boxes[k - 1].right, `${size.name} ${selected}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('variation along the row (spineVary.ts)', () => {
  const tokens: VaryTokens = { backLeast: 0.01, backMost: 0.05, flush: 0.35, gapShare: 0.16, leanShare: 0.6, leanLeast: 1, leanMost: 3 };
  const keys = Array.from({ length: 3000 }, (_, i) => `978${String(i * 7919).padStart(10, '0')}`);
  const all = keys.map((k) => varyOf(k, tokens));

  it('is the same for a book every time', () => {
    expect(varyOf(keys[5], tokens)).toEqual(all[5]);
  });

  it('sets most books a little back, the rest flush, within the tokens; a leaning book stands flush', () => {
    const flush = all.filter((v) => v.back === 0).length / all.length;
    expect(flush).toBeGreaterThan(0.3);
    expect(flush).toBeLessThan(0.5);
    for (const v of all) {
      if (v.back > 0) {
        expect(v.back).toBeGreaterThanOrEqual(tokens.backLeast);
        expect(v.back).toBeLessThanOrEqual(tokens.backMost);
      }
      if (v.leans) expect(v.back).toBe(0);
    }
  });

  it('gives a few books a wider gap, and most of those lean into it', () => {
    const gapped = all.filter((v) => v.slack > 0);
    expect(gapped.length / all.length).toBeGreaterThan(0.12);
    expect(gapped.length / all.length).toBeLessThan(0.2);
    for (const v of gapped) expect(v.slack).toBeLessThanOrEqual(1);
    const leaning = gapped.filter((v) => v.leans).length / gapped.length;
    expect(leaning).toBeGreaterThan(0.5);
    expect(leaning).toBeLessThan(0.7);
    expect(all.filter((v) => v.leans && v.slack === 0)).toEqual([]);
    expect(NO_VARY).toEqual({ back: 0, slack: 0, side: 1, leans: false, lean: 0 });
  });

  it('a lean never reaches the neighbour: its edge moves at most the room there is, at the shorter book’s height', () => {
    for (const room of [1, 3, 5, 8, 12]) {
      for (const contact of [120, 200, 240]) {
        const a = leanAngle(room, contact, 1, 3);
        expect(contact * Math.sin((a * Math.PI) / 180)).toBeLessThanOrEqual(room + 1e-9);
        if (a > 0) expect(a).toBeGreaterThanOrEqual(1);
        expect(a).toBeLessThanOrEqual(3);
      }
    }
    expect(leanAngle(0, 200, 1, 3)).toBe(0);
    expect(leanAngle(-2, 200, 1, 3)).toBe(0);
    expect(leanAngle(8, 200, 1, 3)).toBeCloseTo((Math.asin(8 / 200) * 180) / Math.PI, 6);
  });

  it('none near the middle: the window’s books stand straight, the lean coming back smoothly further out', () => {
    for (let d = 0; d <= WINDOW_REACH + 0.5; d += 0.25) expect(leanKept(d)).toBe(0);
    expect(leanKept(WINDOW_REACH + 2.5)).toBe(1);
    expect(leanKept(-(WINDOW_REACH + 3))).toBe(1);
    let previous = 0;
    for (let d = WINDOW_REACH; d <= WINDOW_REACH + 3; d += 0.01) {
      expect(Math.abs(leanKept(d) - previous)).toBeLessThan(0.02);
      previous = leanKept(d);
    }
  });

  it('a book set back shows along the flat row towards the near end, as far as the angle makes it seem', () => {
    expect(backShift(10, -40)).toBeCloseTo(10 * Math.tan((40 * Math.PI) / 180), 6);
    expect(backShift(10, 40)).toBeLessThan(0);
    expect(backShift(10, 0)).toBe(0);
    expect(backShift(0, -40)).toBe(0);
  });
});

describe('the developer bar and the drawing', () => {
  const page = readFileSync('src/books/shelf/SpineShelfPage.tsx', 'utf8');
  const shelf = readFileSync('src/books/shelf/SpineShelf.tsx', 'utf8');
  const css = readFileSync('src/books/shelf/spineShelf.css', 'utf8');
  const en = readFileSync('src/strings/en.ts', 'utf8');

  it('has Neighbours 0–3 (the token’s until one is picked) and Variation On / Off, in the bar and the slim bar’s Options', () => {
    expect(page).toContain('const NEIGHBOURS = [0, 1, 2, 3] as const;');
    expect(page).toContain('neighbours: NEIGHBOURS.find((n) => n === saved?.neighbours) ?? null');
    expect(page).toContain('variation: saved?.variation !== false');
    expect(page).toContain('{variationChoice}');
    expect(page).toContain('{room && variationChoice}');
    for (const key of ['spineNeighbours', 'spineNeighboursLabel', 'spineVariation', 'spineVariationOn', 'spineVariationOff']) expect(en, key).toMatch(new RegExp(`\\b${key}: '`));
  });

  it('a window’s books show their faces as each sets off, and only the selected one loads the sharper cover', () => {
    expect(css).toContain('transition: opacity var(--duration-crossfade) linear var(--book3d-delay, 0ms);');
    expect(shelf).toContain('sharp={b.rank === 0}');
    // The slow-device cap is the Bookstack's: a second of motion, SLOW_FRAME_MS, one step down at a time.
    expect(shelf).toContain('budgetDue(m.ms, m.frames)');
    expect(shelf).toContain('average > SLOW_FRAME_MS');
  });

  it('the tier handles’ count is a compact chip, on one line with the name on a phone on its side', () => {
    expect(css).toMatch(/\.spine-tiers__count \{[^}]*border-radius: var\(--radius-full\);[^}]*white-space: nowrap;/);
    expect(css).toMatch(/\.spine-page \.spine-tiers__tab \{\n {4}flex-direction: row;\n {4}width: auto;/);
  });
});
