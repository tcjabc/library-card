import { bookThickness, THICKNESS } from '../../staircase/bookShapes';
import { easeStep } from '../../staircase/camera';
import { smoothstep } from '../../staircase/eyeGap';
import { GAP_RAMP, mixedHash } from '../../staircase/stackModel';
import { coverBox, type Box } from './shelfLayout';

/**
 * The spine shelf's arithmetic (prototype, #/dev/shelf; pure, unit-tested; SpineRow.tsx). One row
 * of spines scrolls sideways and snaps a spine to the middle; that one is the selected book. Its
 * spine is raised and enlarged, and the effect falls off over the nearest few on each side. The
 * spines' sizes are the tokens' (--spine-*) scaled per book: thickness as the Bookstack's pile
 * (bookShapes.bookThickness), height a little varied by a hash. A small gap opens either side of
 * the middle spine (as the Bookstack's round its eye-line book, eyeGap.ts), and the row comes to
 * rest with the Bookstack camera's ease (camera.easeStep).
 */

/** The raise falls off over this many spines each side of the middle one (none beyond). */
export const FALLOFF_RANGE = 3;
/**
 * The row settles once it has been still this long (ms): there is no scrollend on Chrome 103 or
 * Safari 15.4. It then glides onto the nearest spine and that book is selected.
 */
export const SETTLE_MS = 120;
/** The glide (the Bookstack camera's ease, camera.easeStep) stops this close to where it is going (px), and lands exactly there. */
export const GLIDE_DONE_PX = 0.5;
/**
 * The gap's push fades out over this many spines past the nearest one each side, a share each, so
 * the nearest neighbour never slides over the next (each gap further out narrows by a fifth of the
 * push, less than the row's own gap). Nothing past them moves.
 */
export const GAP_FADE = 5;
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

/**
 * How much of the gap's push a spine `t` spines from the row's middle gets, signed (away from the
 * middle): none in the middle, opening over the Bookstack's ramp (stackModel.GAP_RAMP, a
 * smoothstep, so it travels with the row), whole one spine out, then fading over GAP_FADE.
 */
export function gapShare(t: number, fade = GAP_FADE): number {
  if (!Number.isFinite(t) || t === 0) return 0;
  const d = Math.abs(t);
  const [a, b] = GAP_RAMP;
  const keep = d <= 1 ? 1 : Math.max(0, 1 - (d - 1) / Math.max(1e-6, fade));
  const share = Math.sign(t) * smoothstep(d, a, b) * keep;
  return share === 0 ? 0 : share;
}

/**
 * How far the nearest neighbours move aside (px) so that `gap` shows between them and the middle
 * spine: the gap less the row's own (`rowGap`), plus how far the middle spine (`middleWidth`, all
 * of the growth) and a neighbour (`neighbourWeight` of it) grow towards each other. Never negative.
 */
export function gapPush(gap: number, rowGap: number, grow: number, middleWidth: number, neighbourWidth: number, neighbourWeight: number): number {
  const reach = (grow / 2) * (middleWidth + neighbourWidth * Math.max(0, neighbourWeight));
  return Math.max(0, gap - rowGap + reach);
}

export interface Move extends Lift {
  /** The share of the gap's push, signed (gapShare). */
  share: number;
}

/**
 * Every spine that moves with the middle at `position` (in spines): its share of the raise and
 * growth (the falloff, or with it off only the middle spine, at rest) and of the gap's push.
 */
export function moves(position: number, count: number, falloff: boolean, range = FALLOFF_RANGE, fade = GAP_FADE): Move[] {
  const out: Move[] = [];
  const reach = Math.max(range + 0.5, fade + 1);
  const from = Math.max(0, Math.floor(position - reach));
  const to = Math.min(count - 1, Math.ceil(position + reach));
  for (let index = from; index <= to; index++) {
    const t = index - position;
    const weight = falloff ? falloffWeight(t, range) : Math.abs(t) < 0.5 ? 1 : 0;
    const share = gapShare(t, fade);
    if (weight > 0 || share !== 0) out.push({ index, weight, share });
  }
  return out;
}

/**
 * One frame of the row's glide to `target` (px): the Bookstack camera's ease (camera.easeStep,
 * EASE_MS), landing exactly on the target once within GLIDE_DONE_PX. Reduced motion: there at once.
 */
export function glideStep(shown: number, target: number, dtMs: number, reduced: boolean): { shown: number; done: boolean } {
  if (reduced || !Number.isFinite(shown)) return { shown: target, done: true };
  const next = easeStep(shown, target, dtMs);
  if (Math.abs(target - next) < GLIDE_DONE_PX) return { shown: target, done: true };
  return { shown: next, done: false };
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

/**
 * Where the panel's cover goes on a phone on its side (the panel a column over its buttons; the
 * room above the buttons `room` tall and `width` wide): beside the title, author and chips (they
 * keep `textMin`, a `gap` between), or above them under the text's `textHeight`, whichever
 * gives the bigger cover at its `aspect`. A tie goes beside.
 */
export function coverPlace(aspect: number, width: number, room: number, textHeight: number, textMin: number, gap: number): { place: 'beside' | 'above'; beside: Box; above: Box } {
  const beside = coverBox(aspect, Math.max(0, width - textMin - gap), Math.max(0, room));
  const above = coverBox(aspect, Math.max(0, width), Math.max(0, room - textHeight - gap));
  return { place: above.width * above.height > beside.width * beside.height ? 'above' : 'beside', beside, above };
}
