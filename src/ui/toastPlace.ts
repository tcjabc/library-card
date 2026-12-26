import { swipeCloses } from '../books/bookFocus';
import { TAP_SLOP } from '../staircase/sheetState';

/**
 * Put on something pinned at the bottom that a toast must not cover (a sheet's footer, the
 * grown-ups' tabs). With the value TOAST_CLEAR_IF_ROOM (a celebration's Next) the toast clears it
 * only where the whole toast fits above it: a very short screen has no room for both.
 */
export const TOAST_CLEAR = 'data-toast-clear';
export const TOAST_CLEAR_IF_ROOM = 'if-room';

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ClearBox extends Box {
  ifRoom?: boolean;
}

/**
 * How far up from the bottom of the screen the toast must start (px; 0: its usual place). It goes
 * above anything marked TOAST_CLEAR that its usual place would cover, and above a soft keyboard
 * (iPhone and iPad draw it over the page). `usual` is the toast's box in its usual place.
 */
export function toastLift(usual: Box, screenHeight: number, keepClear: readonly ClearBox[], keyboard = 0): number {
  const height = usual.bottom - usual.top;
  const bottom = Math.min(usual.bottom, screenHeight - keyboard);
  // Room above it: as much clear of the screen's top as the usual place is of its bottom.
  const fits = (b: Box) => b.top - height >= 2 * (screenHeight - usual.bottom);
  const covered = keepClear.filter((b) => (!b.ifRoom || fits(b)) && b.bottom > b.top && b.left < usual.right && b.right > usual.left && b.top < bottom && b.bottom > bottom - height);
  return Math.max(0, keyboard, ...covered.map((b) => screenHeight - b.top));
}

/** The way a drag is going once it's past the tap slop: sideways or down swipes the toast away, up doesn't. */
export type SwipeWay = 'left' | 'right' | 'down' | 'none';

export function swipeWay(dx: number, dy: number): SwipeWay | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < TAP_SLOP) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy > 0 ? 'down' : 'none';
}

/** How far a drag has gone its own way (never less than 0: back past the start doesn't move the toast). */
export function swipeTravel(way: SwipeWay, dx: number, dy: number): number {
  return Math.max(0, way === 'left' ? -dx : way === 'right' ? dx : way === 'down' ? dy : 0);
}

/** Whether letting go here closes the toast: far enough or a flick, as the book focus view's swipe. */
export function toastSwipeCloses(way: SwipeWay, travel: number, velocity: number, size: { width: number; height: number }): boolean {
  return way !== 'none' && swipeCloses(travel, velocity, way === 'down' ? size.height : size.width);
}
