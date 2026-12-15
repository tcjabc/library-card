import { mixedHash } from '../../staircase/stackModel';

/**
 * Variation along the spine row (prototype, #/dev/shelf; pure, unit-tested): each book a little
 * different, from a hash of its key, the same every time. None of it changes a spine's box (the
 * row measures and centres those): it is all on the book inside it (SpineRow).
 * - Some books sit a little further back (a share of their depth), most flush to the front. The
 *   flat row is one plane (its scroller clips, so it can't hold 3D): there the book moves along
 *   the row as far as it would seem to on the angled shelf (backShift), tucked behind its nearer
 *   neighbour; the 3D books really stand that far back.
 * - A few have a wider gap on one side: the book is drawn a little thinner in its own box, set to
 *   the other side (CSS: --spine-slack).
 * - Most of those lean into that gap, a degree or few, never into the next book (leanAngle).
 */

/** The variation's amounts (theme.css: --spine-vary-*). */
export interface VaryTokens {
  /** How far back a book can sit: the least and most share of its depth. */
  backLeast: number;
  backMost: number;
  /** The share of books standing flush. */
  flush: number;
  /** The share of books with a wider gap on one side. */
  gapShare: number;
  /** The share of those that lean into it, and the lean's least and most (degrees). */
  leanShare: number;
  leanLeast: number;
  leanMost: number;
}

/** One book's variation. */
export interface Vary {
  /** How far back it sits: a share of its depth (0: flush). */
  back: number;
  /** Its wider gap: a share of --spine-vary-gap (0: none), and on which side. */
  slack: number;
  side: -1 | 1;
  /** Leans into its gap, and how far it would like to (0–1: from the least lean to the most; leanAngle keeps it off its neighbour). */
  leans: boolean;
  lean: number;
}

export const NO_VARY: Vary = { back: 0, slack: 0, side: 1, leans: false, lean: 0 };

/** The share of a wide gap's room a book's slack takes at least (the rest of the way to --spine-vary-gap is the hash's). */
const SLACK_LEAST = 0.45;

const unit = (key: string, what: string) => mixedHash(`spine-vary-${what}|${key}`) / 2 ** 32;

export function varyOf(key: string, t: VaryTokens): Vary {
  const g = unit(key, 'gap');
  const slack = g < t.gapShare ? SLACK_LEAST + (1 - SLACK_LEAST) * (g / Math.max(1e-6, t.gapShare)) : 0;
  const side: -1 | 1 = unit(key, 'side') < 0.5 ? -1 : 1;
  const leans = slack > 0 && unit(key, 'lean') < t.leanShare;
  // A book that leans stands flush: leaning back among nearer books would go through them.
  const u = unit(key, 'back');
  const back = leans || u < t.flush ? 0 : t.backLeast + (t.backMost - t.backLeast) * ((u - t.flush) / Math.max(1e-6, 1 - t.flush));
  return { back, slack, side, leans, lean: leans ? unit(key, 'lean-angle') : 0 };
}

/**
 * How far a book leans into the space beside it (degrees; 0: upright): pivoting on its bottom
 * corner on that side, its edge moves over `room` px at the height where it would meet its
 * neighbour (`contact`: the shorter of the two), so it never reaches it. Under `least`, it stands
 * upright instead (a lean too small to read as one); never more than `most`.
 */
export function leanAngle(room: number, contact: number, least: number, most: number): number {
  if (!(room > 0) || !(contact > 0)) return 0;
  const a = (Math.asin(Math.min(1, room / contact)) * 180) / Math.PI;
  return a < least ? 0 : Math.min(most, a);
}

/**
 * How far along the flat row a book `depth` px further back seems to stand on a shelf turned
 * `angle` degrees (as CSS rotateY): seen square on, a point behind the row's plane shows where the
 * plane is that much nearer the near end. Positive: towards the near end (the right, with the
 * token's negative angle).
 */
export function backShift(depth: number, angle: number): number {
  const a = (Math.abs(angle) * Math.PI) / 180;
  if (!(depth > 0) || !(a > 0) || a >= Math.PI / 2) return 0;
  return depth * Math.tan(a) * (angle < 0 ? 1 : -1);
}
