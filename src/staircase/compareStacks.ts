/**
 * The Bookstack's overview (pure, unit-tested): every stack of the household side by side for one
 * period, the whole family's first, then the signed-in reader's ("Me"), then everyone else's in
 * their usual order (listReaders: by name), grown-ups included. StackOverview.tsx draws them.
 *
 * Each stack is the 3D view's own filter (viewItems = stackFilter.filterStack), so a stack in the
 * overview always holds exactly the books its 3D view shows. Only readers in the household's list
 * get a stack: a reader who is gone has none, though their books stay in the family's.
 *
 * Heights are relative: the tallest stack in the view gets the most slabs (its count, at most
 * OVERVIEW_MAX_SLABS), the rest in proportion, and a stack with any books at least one slab, so it
 * always stands above a flat base. Which books the slabs show, and how loosely each lies, are
 * fixed by the books' keys (mixedHash), so the drawing is the same on every render.
 */
import { assignReaderColors } from '../journeys/staircase';
import { FAMILY, filterStack, type StackPeriod, type StackWho } from './stackFilter';
import { READER_COLOURS, type StackItem } from './stackItems';
import { mixedHash } from './stackModel';

/** The most slabs a stack is drawn with (the tallest stack in a view, if it has this many books or more). */
export const OVERVIEW_MAX_SLABS = 40;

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

/**
 * How many slabs each stack is drawn with, from its number of books: the tallest gets
 * min(its count, `cap`), the others in proportion, never fewer than one for a stack with books
 * and none for a stack without.
 */
export function overviewSlabs(counts: readonly number[], cap: number = OVERVIEW_MAX_SLABS): number[] {
  const sizes = counts.map((n) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0));
  const most = Math.max(0, ...sizes);
  if (most === 0) return sizes.map(() => 0);
  const top = Math.min(most, Math.max(1, Math.floor(cap)));
  return sizes.map((n) => (n === 0 ? 0 : Math.min(top, Math.max(1, Math.round((n * top) / most)))));
}

/**
 * Which of a stack's `count` books (oldest first) its `slabs` slabs show, bottom up: spread
 * evenly over the whole stack, the oldest at the bottom and the newest on top.
 */
export function slabPicks(count: number, slabs: number): number[] {
  const n = Math.max(0, Math.floor(count));
  const s = Math.min(n, Math.max(0, Math.floor(slabs)));
  if (s === 0) return [];
  if (s === 1) return [n - 1];
  return Array.from({ length: s }, (_, j) => Math.round((j * (n - 1)) / (s - 1)));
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

/** A slab is never thicker than this share of the book width, so a short pile looks like a few books, not a tower. */
export const SLAB_MAX_SHARE = 0.2;
/** The stacks' book width as a share of their column's width (at most `maxBook`). */
export const BOOK_SHARE = 0.78;

/**
 * The size of the slabs in an area `width` by `height` (px) where the tallest stack has
 * `maxSlabs` slabs: one thickness for every stack, so their heights compare, and the tallest
 * always fits (40 slabs in a phone on its side are about 5 px each). Books are at most `maxBook`
 * wide, so wide columns (a tablet, a phone on its side) still show books, not planks.
 */
export function slabSize(width: number, height: number, maxSlabs: number, maxBook: number = Infinity): { book: number; thickness: number } {
  const book = Math.min(Math.max(0, width) * BOOK_SHARE, Math.max(0, maxBook));
  const fit = Math.max(0, height) / Math.max(1, Math.floor(maxSlabs));
  return { book, thickness: Math.min(book * SLAB_MAX_SHARE, fit) };
}
