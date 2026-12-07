/**
 * The Bookstack's overview (pure, unit-tested): every stack of the household side by side for one
 * period, the whole family's first, then the signed-in reader's ("Me"), then everyone else's in
 * their usual order (listReaders: by name), grown-ups included. StackOverview.tsx draws them.
 *
 * Each stack is the 3D view's own filter (viewItems = stackFilter.filterStack), so a stack in the
 * overview always holds exactly the books its 3D view shows. Only readers in the household's list
 * get a stack: a reader who is gone has none, though their books stay in the family's.
 *
 * Heights are proportional and uncapped: every book is one slab, and one step (px per book) is
 * shared by all the stacks (overviewLayout), so a stack of 1 is one step tall and a stack of 5,000
 * is 5,000 steps; when the tallest doesn't fit, the overview scrolls up from the ground. How
 * loosely each book lies is fixed by its key (mixedHash), so the drawing is the same every time.
 * The drawing is cut into tiles (overviewTiles) that a phone's canvas can hold.
 */
import { assignReaderColors } from '../journeys/staircase';
import { FAMILY, filterStack, type StackPeriod, type StackWho } from './stackFilter';
import { READER_COLOURS, type StackItem } from './stackItems';
import { mixedHash } from './stackModel';

/**
 * One view of the household's stack books `all` (oldest first): `who`'s books read in `period`,
 * numbered within it. The 3D view and the overview both use it, so they always agree.
 */
export function viewItems(all: readonly StackItem[], who: StackWho, period: StackPeriod, zone: string): readonly StackItem[] {
  return filterStack(all, who, period, zone);
}

export interface CompareStack {
  who: StackWho;
  /** The signed-in reader's own stack (labelled "Me"). */
  me: boolean;
  /** The reader's colour (1 … READER_COLOURS, as on the pile's bands); 0 for the family's stack. */
  colour: number;
  items: readonly StackItem[];
}

/**
 * The household's stacks in order (the overview's, and the swipe's between stacks): the family's,
 * then `me` (if they are in `readers`), then the other readers in the order given.
 */
export function stackOrder(readers: readonly { id: string }[], me: string | null): StackWho[] {
  const mine = me ? readers.find((r) => r.id === me) : undefined;
  return [FAMILY, ...(mine ? [mine.id] : []), ...readers.filter((r) => r.id !== mine?.id).map((r) => r.id)];
}

/**
 * The overview's stacks for `period`: the family's, then `me` (if they are in `readers`), then
 * the other readers in the order given. Every listed reader gets a stack, with no books or many.
 */
export function compareStacks(
  all: readonly StackItem[],
  readers: readonly { id: string }[],
  me: string | null,
  period: StackPeriod,
  zone: string,
): CompareStack[] {
  const colours = assignReaderColors(
    readers.map((r) => r.id),
    READER_COLOURS,
  );
  return stackOrder(readers, me).map((who) => ({
    who,
    me: who !== FAMILY && who === me,
    colour: who === FAMILY ? 0 : (colours.get(who) ?? 0) + 1,
    items: viewItems(all, who, period, zone),
  }));
}

export interface SlabLook {
  /** The slab's width as a share of the stack's book width (0.78 … 1). */
  width: number;
  /** Its offset sideways from the stack's middle, as a share of the book width (-0.07 … 0.07). */
  shift: number;
  /** Its tilt in degrees (-1.5 … 1.5). */
  tilt: number;
}

const unit = (seed: string, part: string, key: string) => mixedHash(`${seed}|overview|${part}|${key}`) / 2 ** 32;

/** How a book lies in a stack (loosely misaligned), from the household and the book's key: the same every time. */
export function slabLook(seed: string, key: string): SlabLook {
  return {
    width: Math.round((0.78 + unit(seed, 'width', key) * 0.22) * 1000) / 1000,
    shift: Math.round((unit(seed, 'shift', key) * 2 - 1) * 0.07 * 1000) / 1000,
    tilt: Math.round((unit(seed, 'tilt', key) * 2 - 1) * 1.5 * 10) / 10,
  };
}

/** A step (one book's thickness) is at most this share of the book width, so a short pile looks like books, not a tower. */
export const STEP_MAX_SHARE = 0.2;
/** The stacks' book width as a share of their column's width (at most `maxBook`). */
export const BOOK_SHARE = 0.78;

/** The room the overview leaves round the stacks (px, from the theme's tokens). */
export interface OverviewRoom {
  /** Above the tallest stack. */
  top: number;
  /** Between the bottom of the pile area and the base the stacks stand on. */
  base: number;
  /** The meadow under the pile area, where the names are. */
  ground: number;
  /** The widest a book is drawn. */
  maxBook: number;
  /** A step is never thinner than this (then the overview scrolls) … */
  stepMin: number;
  /** … nor thicker than this (or STEP_MAX_SHARE of the book width). */
  stepMax: number;
}

export interface OverviewLayout {
  /** The books' width (px). */
  book: number;
  /** One book's thickness (px), the same in every stack. */
  step: number;
  /** Each stack's height: exactly its count × step (0 for none: a flat base only). */
  heights: number[];
  /** The whole drawing's height (px): at least the view's, taller when the tallest stack needs it. */
  height: number;
  /** Where the stacks stand: the base's distance from the drawing's top (px). */
  base: number;
}

const count = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/**
 * The step for stacks whose tallest has `tallest` books in an `area` px tall, with books `book` px
 * wide: the area shared out (so the tallest fills it), but at least `stepMin` and at most `stepMax`
 * and STEP_MAX_SHARE of the book width. The minimum wins when the two cross (very narrow columns).
 */
export function overviewStep(area: number, tallest: number, book: number, stepMin: number, stepMax: number): number {
  const low = Math.max(0, stepMin);
  const high = Math.max(low, Math.min(stepMax, Math.max(0, book) * STEP_MAX_SHARE));
  const n = count(tallest);
  if (n === 0) return high;
  return Math.min(high, Math.max(low, Math.max(0, area) / n));
}

/**
 * The overview's layout: stacks of `counts` books in columns `column` px wide, in a view `view` px
 * tall. One step for all (overviewStep), every stack exactly count × step tall, and the drawing as
 * tall as the view or as the tallest stack needs (then it scrolls), the base `room.base` above the
 * meadow at the bottom.
 */
export function overviewLayout(counts: readonly number[], column: number, view: number, room: OverviewRoom): OverviewLayout {
  const sizes = counts.map(count);
  const tallest = Math.max(0, ...sizes);
  const book = Math.min(Math.max(0, column) * BOOK_SHARE, Math.max(0, room.maxBook));
  const below = room.base + room.ground;
  const area = Math.max(0, view) - room.top - below;
  const step = overviewStep(area, tallest, book, room.stepMin, room.stepMax);
  const heights = sizes.map((n) => n * step);
  const height = Math.max(Math.max(0, view), room.top + tallest * step + below);
  return { book, step, heights, height, base: height - below };
}

/**
 * Where the overview's scroll opens: at the ground (the bottom of the drawing), or `fromBottom` px
 * above it (to keep the view where it was when the size changes), never past either end.
 */
export function overviewScrollStart(height: number, view: number, fromBottom = 0): number {
  const most = Math.max(0, height - Math.max(0, view));
  return Math.min(most, Math.max(0, most - Math.max(0, fromBottom)));
}

// Tiles: the drawing is cut into canvases a phone can hold.

/** A tile's height (CSS px) when nothing smaller is needed. */
export const TILE_HEIGHT = 4096;
/** The longest side of a canvas (device px) every supported browser draws. */
export const CANVAS_MAX_SIDE = 32767;
/** The most pixels one canvas may have (iOS Safari: 16,777,216). */
export const CANVAS_MAX_AREA = 16777216;
/** The most pixels all the tiles together may have (4 bytes each: 128 MB); past it they're drawn at scale 1. */
export const TILES_MAX_PIXELS = 33554432;

/** The scale the tiles are drawn at: the device's pixel ratio up to 2, down to 1 if the whole drawing would be too big. */
export function overviewScale(ratio: number, width: number, height: number): number {
  const scale = Math.min(2, Math.max(1, Number.isFinite(ratio) ? ratio : 1));
  const area = Math.max(0, width) * Math.max(0, height) * scale * scale;
  return area > TILES_MAX_PIXELS ? 1 : scale;
}

export interface OverviewTile {
  /** Its top in the drawing (CSS px). */
  top: number;
  /** Its height (CSS px). */
  height: number;
}

/**
 * The tiles of a drawing `width` by `height` CSS px drawn at `scale`: TILE_HEIGHT tall (shorter if a
 * tile that size would pass a canvas limit), top to bottom with no gaps, the last one what's left.
 */
export function overviewTiles(width: number, height: number, scale: number): OverviewTile[] {
  const h = Math.max(0, height);
  if (h === 0 || width <= 0) return [];
  const s = Math.max(1, scale);
  const rowPixels = Math.ceil(width * s) * s;
  const size = Math.max(1, Math.floor(Math.min(TILE_HEIGHT, CANVAS_MAX_SIDE / s, CANVAS_MAX_AREA / rowPixels)));
  const tiles: OverviewTile[] = [];
  for (let top = 0; top < h; top += size) tiles.push({ top, height: Math.min(size, h - top) });
  return tiles;
}

/**
 * Which of a stack's `count` slabs (0 the oldest, at the bottom) a tile may show, as [from, to): the
 * slabs standing on `base` with `step` px each that come within `margin` px of the tile (a tilted
 * slab reaches a little past its own band). Anything outside is clipped anyway; this keeps the
 * drawing to the slabs that matter.
 */
export function tileSlabs(tile: OverviewTile, base: number, step: number, count: number, margin: number): [number, number] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0 || step <= 0) return [0, 0];
  const from = Math.max(0, Math.floor((base - tile.top - tile.height - margin) / step) - 1);
  const to = Math.min(n, Math.ceil((base - tile.top + margin) / step) + 1);
  return from < to ? [from, to] : [0, 0];
}
