/**
 * The book focus view (BookFocus.tsx; docs/layout.md, "The book focus view"), the parts that are
 * pure and unit-tested: its sharper cover, the swipe that closes it, and what the browser's Back
 * does while it is open.
 */

import { FLICK_SPEED, TAP_SLOP } from '../staircase/sheetState';

/**
 * The larger copy of an Open Library cover (-L, about 500 px wide) for a stored -M one (180 px,
 * soft at the focus view's size), or null for any other cover (a photo is already full size).
 * The -M copy shows at once (it is cached from the grid); the -L one fades in over it.
 */
export function largerCoverUrl(url: string | null): string | null {
  if (!url) return null;
  const match = /^(https:\/\/covers\.openlibrary\.org\/b\/(?:isbn|id|olid)\/[^/?#]+)-M\.jpg(\?[^#]*)?$/.exec(url);
  return match ? `${match[1]}-L.jpg${match[2] ?? ''}` : null;
}

/** A downward drag at least this far (px), or a third of the card's height when that is less, closes the view. */
export const FOCUS_SWIPE_DISTANCE = 120;

/**
 * Whether a drag that ended `dy` px below where it started (up is negative), moving down at
 * `velocity` px/ms, closes the view: far enough, or a flick down past the tap slop (as the
 * Bookstack's book sheet, sheetState.ts).
 */
export function swipeCloses(dy: number, velocity: number, cardHeight: number): boolean {
  if (dy <= TAP_SLOP) return false;
  return dy >= Math.min(FOCUS_SWIPE_DISTANCE, cardHeight / 3) || velocity >= FLICK_SPEED;
}

/** px/ms downwards over the last ~100 ms of a drag (samples oldest first, `t` in ms). */
export function dragSpeed(samples: readonly { t: number; y: number }[]): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const first = samples.find((s) => last.t - s.t <= 100) ?? samples[0];
  const dt = last.t - first.t;
  return dt > 0 ? (last.y - first.y) / dt : 0;
}

/**
 * The browser's Back (or gesture) while the view is open. The view keeps a history entry; Back
 * leaves it. Only the topmost dialog closes:
 * - "stay": the history entry is still ours (another one was left), nothing to do;
 * - "close-top": a dialog opened over the view (the read sheet) is on top: that one closes, and the
 *   view stays open with its entry put back;
 * - "close": the view is on top: it closes.
 */
export function focusBackStep(onOwnEntry: boolean, viewIsTop: boolean): 'stay' | 'close-top' | 'close' {
  if (onOwnEntry) return 'stay';
  return viewIsTop ? 'close' : 'close-top';
}
