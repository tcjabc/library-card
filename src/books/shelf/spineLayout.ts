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
 * The preload window (SpineShelf: the covers fetched ahead round the selected book, --spine-window;
 * the developer bar's Neighbours) has at most this many books each side. Leans stay this far
 * from the middle and a little further (leanKept).
 */
export const WINDOW_REACH = 3;
/** The covers fetched ahead reach this many books past the window each side. */
export const PRELOAD_PAST_WINDOW = 4;
/**
 * While the row moves, at most this many 3D books (the books either side of the middle, each
 * pulled out by its pullWeight); at rest only the selected one. The slow-device cap steps it down.
 */
export const MOTION_BOOKS = 2;
/**
 * Spacing the row's neighbours apart may push them on past the gap's own fade (a grown slipcase
 * beside thin books); it is worked out over at most this many spines each side of the middle.
 */
export const SPACE_REACH = 40;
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
export function spineWidthScale(isbn: string, pages: number | null = null): number {
  return bookThickness(isbn, pages) / THICKNESS;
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
 * How far a book `t` spines from the row's middle is pulled out of the row as the row moves (0–1):
 * the gap's own curve (gapShare's GAP_RAMP smoothstep) the other way round, so the book comes out
 * as the gap round it opens: all the way while within the ramp's start of the middle, none one
 * spine away or more. `span` squeezes it into a narrower stretch (½: only the nearest book is ever
 * out, the slow-device cap's one book at a time).
 */
export function pullWeight(t: number, span = 1): number {
  if (!Number.isFinite(t)) return 0;
  const [a, b] = GAP_RAMP;
  const w = 1 - smoothstep(Math.abs(t) / Math.max(1e-6, span), a, b);
  return w <= 0 ? 0 : w;
}

/**
 * The books pulled out of the row with its middle at `position` (spines along the row) while it
 * moves, and how far (pullWeight), for at most `books` 3D books (MOTION_BOOKS: the two either
 * side of the middle; 1: the nearest only, the curve over half a spine, so none ever pops out of
 * sight part way; 0: none). Books at weight 0 are left out.
 */
export function motionPulls(position: number, count: number, books: number = MOTION_BOOKS): Lift[] {
  if (books <= 0 || count <= 0 || !Number.isFinite(position)) return [];
  const p = Math.min(count - 1, Math.max(0, position));
  const span = books >= 2 ? 1 : 0.5;
  const out: Lift[] = [];
  for (const index of new Set([Math.floor(p), Math.ceil(p)])) {
    const weight = pullWeight(index - p, span);
    if (weight > 0) out.push({ index, weight });
  }
  return out;
}

/**
 * The Real 3D row's books past the screen's edge each side (an experiment: the developer bar's
 * Books) at each step of the slow-device cap: `real` (the token's), then 1, then none of the row
 * (-1: flat spines, the 3D books as without it). Never back up for the visit.
 */
export function realBufferAt(step: number, real: number): number {
  if (real <= 0) return -1;
  return step <= 0 ? real : step === 1 ? Math.min(1, real) : -1;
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

/**
 * The gap's push with the middle at `position` (spines along the row): gapPush for the spine either
 * side of the middle (its own width and its neighbours'), blended by how far the middle is between
 * them, so the push never jumps as the middle passes from a thin book to a thick one (a set).
 */
export function pushAt(position: number, widths: readonly number[], gap: number, rowGap: number, grow: number, neighbourWeight: number): number {
  const n = widths.length;
  if (n === 0 || !Number.isFinite(position)) return 0;
  const p = Math.min(n - 1, Math.max(0, position));
  const a = Math.floor(p);
  const b = Math.min(n - 1, a + 1);
  const at = (m: number) => {
    const near = ((widths[m - 1] ?? widths[m + 1] ?? 0) + (widths[m + 1] ?? widths[m - 1] ?? 0)) / 2;
    return gapPush(gap, rowGap, grow, widths[m], near, neighbourWeight);
  };
  const u = smoothstep(p - a, 0, 1);
  return u === 0 ? at(a) : at(a) * (1 - u) + at(b) * u;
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

/** A spine that moves with the middle, spaced from its neighbours (spacedMoves). */
export interface Spaced {
  index: number;
  /** 0–1: the share of the raise and the growth. */
  weight: number;
  /** How far it moves along the row (px), away from the middle: negative to the left. */
  offset: number;
}

/**
 * Every spine that moves with the middle at `position`, spaced so that no two neighbours ever
 * overlap, grown or not: the falloff's growth and the gap's push as moves() gives them, then
 * each spine moved on, outwards from the middle, as far as it needs to stand `clear` px off the
 * one before it (each book's box from `lefts` and `widths`, grown by its weight about its
 * centre, as the row grows them). A push that runs on past the gap's fade narrows by the row's
 * own gap less `clear` at each spine, so it ends.
 *
 * Worked out twice, holding still the spine either side of the middle, and blended by how far
 * the middle is between them: every gap is the same blend of two gaps of at least `clear`, so it
 * is at least `clear` too, and nothing jumps as the middle passes from one spine to the next.
 */
export function spacedMoves(
  position: number,
  count: number,
  falloff: boolean,
  push: number,
  grow: number,
  lefts: readonly number[],
  widths: readonly number[],
  clear: number,
  reach = SPACE_REACH,
): Spaced[] {
  const n = Math.min(count, lefts.length, widths.length);
  if (n <= 0 || !Number.isFinite(position)) return [];
  const p = Math.min(n - 1, Math.max(0, position));
  const base = moves(p, n, falloff);
  const weight = new Map<number, number>();
  const pushed = new Map<number, number>();
  for (const m of base) {
    weight.set(m.index, m.weight);
    if (m.share !== 0) pushed.set(m.index, push * m.share);
  }
  const a = Math.floor(p);
  const b = Math.min(n - 1, a + 1);
  const lo = Math.max(0, a - reach);
  const hi = Math.min(n - 1, b + reach);
  const wt = (i: number) => weight.get(i) ?? 0;
  const half = (i: number) => (widths[i] * (1 + grow * wt(i))) / 2;
  const centre = (i: number) => lefts[i] + widths[i] / 2;
  const lastMoved = base.length > 0 ? base[base.length - 1].index : a;
  const firstMoved = base.length > 0 ? base[0].index : a;

  /** The offsets with spine `anchor` held where moves() puts it. */
  const solve = (anchor: number): Map<number, number> => {
    const off = new Map(pushed);
    const at = (i: number) => off.get(i) ?? 0;
    for (let i = anchor + 1; i <= hi; i++) {
      const need = centre(i - 1) + at(i - 1) + half(i - 1) + clear - (centre(i) - half(i));
      if (need > at(i)) off.set(i, need);
      else if (i > lastMoved) break;
    }
    for (let i = anchor - 1; i >= lo; i--) {
      const need = centre(i + 1) + at(i + 1) - half(i + 1) - clear - (centre(i) + half(i));
      if (need < at(i)) off.set(i, need);
      else if (i < firstMoved) break;
    }
    return off;
  };

  const u = smoothstep(p - a, 0, 1);
  const first = solve(a);
  const second = b === a || u === 0 ? first : solve(b);
  const indexes = new Set<number>([...weight.keys(), ...first.keys(), ...second.keys()]);
  const out: Spaced[] = [];
  for (const index of indexes) {
    const offset = (first.get(index) ?? 0) * (1 - u) + (second.get(index) ?? 0) * u;
    const w = wt(index);
    if (offset !== 0 || w > 0) out.push({ index, weight: w, offset });
  }
  return out.sort((x, y) => x.index - y.index);
}

/**
 * How much of its lean a book keeps `distance` spines from the row's middle: none within
 * WINDOW_REACH of it (the books by the selected one stand straight, and the one in the middle
 * comes out), all of it two spines further out, eased between, so a lean never jumps as the row
 * moves.
 */
export function leanKept(distance: number): number {
  return smoothstep(Math.abs(distance), WINDOW_REACH + 0.5, WINDOW_REACH + 2.5);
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
