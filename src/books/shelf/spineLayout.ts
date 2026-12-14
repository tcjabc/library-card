import { bookThickness, THICKNESS } from '../../staircase/bookShapes';
import { mixedHash } from '../../staircase/stackModel';

/**
 * The spine shelf's arithmetic (prototype, #/dev/shelf; pure, unit-tested; SpineRow.tsx). One row
 * of spines scrolls sideways and snaps a spine to the middle; that one is the selected book. Its
 * spine is raised and enlarged, and the effect falls off over the nearest few on each side. The
 * spines' sizes are the tokens' (--spine-*) scaled per book: thickness as the Bookstack's pile
 * (bookShapes.bookThickness), height a little varied by a hash.
 */

/** The raise falls off over this many spines each side of the middle one (none beyond). */
export const FALLOFF_RANGE = 3;
/** The selection is committed once the row has been still this long (ms): there is no scrollend on Chrome 103 or Safari 15.4. */
export const SETTLE_MS = 120;
/** The covers of this many books each side of the selected one are fetched ahead, nearest first. */
export const PRELOAD_NEIGHBOURS = 6;
/**
 * While the raise follows the row, the books this many each side of the middle are layers ahead of
 * it (will-change: transform), so moving the raise only moves layers (SpineRow.tsx).
 */
export const LAYER_REACH = 16;
/** A spine's height is this share of --spine-height, varied by a hash of the book, so the row isn't a fence. */
export const SPINE_HEIGHT_RANGE: readonly [number, number] = [0.84, 1];
/** A set's slipcase is as thick as this many books, at least and at most. */
export const SLIPCASE_BOOKS: readonly [number, number] = [2, 4];
/**
 * Where the spine shelf has room: a row of spines and the selected book's panel above it (or
 * beside it; on a phone on its side, PHONE_LANDSCAPE_BAND, always beside it). Only a phone upright
 * (narrower than 30rem) shows Covers instead, and a window too short for even the phone layout
 * (18rem: Safari on a small phone on its side, toolbar showing, is about 20rem).
 */
export const SPINE_ROOM_QUERY = '(min-width: 30rem) and (min-height: 18rem)';

/** A book's spine width as a share of --spine-width: its thickness in the pile over the reference book's. */
export function spineWidthScale(isbn: string): number {
  return bookThickness(isbn) / THICKNESS;
}

/** A set's slipcase: as thick as its books (2 to 4 of them), each the reference thickness. */
export function slipcaseWidthScale(books: number): number {
  const [least, most] = SLIPCASE_BOOKS;
  return Math.min(most, Math.max(least, Math.round(books) || least));
}

/** A spine's height as a share of --spine-height. */
export function spineHeightScale(key: string): number {
  const [low, high] = SPINE_HEIGHT_RANGE;
  return low + (high - low) * (mixedHash(`spine-height|${key}`) / 2 ** 32);
}

/** The spine whose centre is nearest `x` (centres in order, left to right); -1 for none. Binary search. */
export function nearestIndex(centres: readonly number[], x: number): number {
  const n = centres.length;
  if (n === 0) return -1;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (centres[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && Math.abs(centres[lo - 1] - x) <= Math.abs(centres[lo] - x) ? lo - 1 : lo;
}

/**
 * Where `x` is along the row in spines: 2 at the third spine's centre, 2.5 halfway to the fourth's.
 * Clamped to the first and last.
 */
export function fractionalIndex(centres: readonly number[], x: number): number {
  const i = nearestIndex(centres, x);
  if (i < 0) return 0;
  const c = centres[i];
  if (x >= c && i < centres.length - 1) return i + Math.min(1, (x - c) / Math.max(1e-6, centres[i + 1] - c));
  if (x < c && i > 0) return i - Math.min(1, (c - x) / Math.max(1e-6, c - centres[i - 1]));
  return i;
}

/** How much of the raise a spine `distance` spines from the middle gets: 1 in the middle, easing to 0 by FALLOFF_RANGE + ½. */
export function falloffWeight(distance: number, range = FALLOFF_RANGE): number {
  const u = Math.abs(distance) / (range + 0.5);
  return u >= 1 ? 0 : (1 - u) * (1 - u);
}

export interface Lift {
  index: number;
  /** 0–1: the share of the raise and the growth. */
  weight: number;
}

/** The spines near the middle and their weights (those with none left out). */
export function lifts(position: number, count: number, range = FALLOFF_RANGE): Lift[] {
  const out: Lift[] = [];
  const from = Math.max(0, Math.floor(position - range - 0.5));
  const to = Math.min(count - 1, Math.ceil(position + range + 0.5));
  for (let index = from; index <= to; index++) {
    const weight = falloffWeight(index - position, range);
    if (weight > 0) out.push({ index, weight });
  }
  return out;
}

/** The scroll position that puts a spine's centre in the middle of a `viewport`-wide row, within 0…max. */
export function scrollLeftFor(centre: number, viewport: number, max: number): number {
  return Math.min(Math.max(0, max), Math.max(0, Math.round(centre - viewport / 2)));
}

/** The book an arrow key (or Home / End) moves to from `from`, or null for any other key. */
export function stepIndex(from: number, key: string, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return Math.min(count - 1, from + 1);
    case 'ArrowLeft':
    case 'ArrowUp':
      return Math.max(0, from - 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** The first and last spine to keep as layers round spine `around` (first > last for none). */
export function layerWindow(around: number, count: number, reach = LAYER_REACH): [number, number] {
  if (count <= 0) return [0, -1];
  const middle = Math.min(count - 1, Math.max(0, Math.round(around)));
  return [Math.max(0, middle - reach), Math.min(count - 1, middle + reach)];
}

/** The books each side of `index`, nearest first, alternating right then left (the way the row is read). */
export function neighboursNearestFirst(index: number, count: number, reach = PRELOAD_NEIGHBOURS): number[] {
  const out: number[] = [];
  for (let d = 1; d <= reach; d++) {
    if (index + d < count) out.push(index + d);
    if (index - d >= 0) out.push(index - d);
  }
  return out;
}

/**
 * Which book to select after the books changed (a book returned, a filter): the same one when it
 * is still there, else the one now where it was (the next), else the last.
 */
export function keptIndex(keys: readonly string[], key: string | null, previousIndex: number): number {
  if (keys.length === 0) return -1;
  if (key !== null) {
    const same = keys.indexOf(key);
    if (same >= 0) return same;
  }
  return Math.min(keys.length - 1, Math.max(0, previousIndex));
}
