/**
 * The Bookstack's swipe between stacks (pure, unit-tested): which stack comes next, where its pile
 * opens, and which touches count as a swipe. FamilyStack.tsx wires it up; the pile changes by the
 * view-change path (CanvasStack's `view` and `viewStart`), so a swipe never drops a book or thuds.
 *
 * The stacks are the overview's, in its order (compareStacks.stackOrder): the family's, the
 * signed-in reader's, then everyone else's. There's no wrapping: past either end nothing happens.
 *
 * Same book number: the book at the eye line has a number in its view (the flag number, the oldest
 * book is 1), and the next stack opens on the book with that number, or on its newest book if it
 * has fewer. It's worked out from book indexes (number - 1), never from scroll offsets, which count
 * from the newest book and so differ between piles of different sizes.
 */
import type { StackWho } from './stackFilter';

/** A step through the stacks: +1 the next one, -1 the previous one. */
export type StackStep = 1 | -1;

/**
 * What a swipe to the LEFT does (the finger moves left): +1 the next stack, as a page turns. A
 * swipe to the right does the opposite, and so do the arrow keys (→ as a swipe to the left).
 * Flip it here to turn every direction round.
 */
export const SWIPE_LEFT_STEP: StackStep = 1;

/** The stack `step` away from `current` in `order`, or null at either end (or if `current` isn't there). */
export function stackAfter(order: readonly StackWho[], current: StackWho, step: StackStep): StackWho | null {
  const at = order.indexOf(current);
  if (at < 0) return null;
  return order[at + step] ?? null;
}

/**
 * Where the next stack's pile opens (a book index for CanvasStack's `viewStart`), from the book
 * index `book` at the eye line where the swipe started (or the last one known, through empty
 * stacks): the same index, or the newest book of a smaller pile. Null when there's nothing to keep
 * (the camera then opens by the usual rule) or when the next pile is empty.
 */
export function sameBookStart(book: number | null, count: number): number | null {
  const n = Number.isFinite(count) ? Math.floor(count) : 0;
  if (n <= 0 || book === null || !Number.isFinite(book)) return null;
  return Math.min(Math.max(0, Math.floor(book)), n - 1);
}

// The swipe itself.

/** Movement under this is a tap or a wobble: no direction yet (px). */
export const SWIPE_SLOP = 10;
/** A swipe moves at least this far sideways (px). */
export const SWIPE_MIN = 40;
/** And clearly sideways: at least this many times as far as it moves up or down. */
export const SWIPE_RATIO = 2;
/** Touches that start this close to the screen's left edge are the browser's (Safari's swipe back) (px). */
export const SWIPE_EDGE = 24;

/** One pointer's event, as plain values (from a PointerEvent: pointerId, pointerType, clientX, clientY, isPrimary). */
export interface SwipePoint {
  id: number;
  type: string;
  x: number;
  y: number;
  /** isPrimary: the first finger down when no other is (so any pointer still counted as down was missed). */
  primary?: boolean;
}

interface Track {
  id: number;
  x: number;
  y: number;
  /** open: still within the slop; across: sideways for good; other: anything else, for good. */
  way: 'open' | 'across' | 'other';
}

/** Past the slop, a track's direction is decided once. */
function lock(t: Track, p: SwipePoint): void {
  if (t.way !== 'open') return;
  const dx = p.x - t.x;
  const dy = p.y - t.y;
  if (Math.hypot(dx, dy) < SWIPE_SLOP) return;
  t.way = Math.abs(dx) > SWIPE_RATIO * Math.abs(dy) ? 'across' : 'other';
}

/**
 * Follows the pointers on the pile and says when one made a swipe. Only touch and pen count (a
 * mouse uses the arrow keys and the buttons). A second finger ends it (pinching comes later), and
 * so does a pointercancel (the browser took the touch to scroll the pile). Once it has moved past
 * the slop, the touch is sideways or not for good: a vertical drag never turns into a swipe.
 */
export class SwipeTracker {
  private down = new Set<number>();
  private track: Track | null = null;

  /** A pointer went down. `blocked`: it started somewhere swipes don't (a button, the overview…). */
  start(p: SwipePoint, blocked = false): void {
    if (p.primary) this.down.clear();
    this.down.add(p.id);
    if (this.down.size > 1) {
      this.track = null;
      return;
    }
    const ours = (p.type === 'touch' || p.type === 'pen') && !blocked && p.x >= SWIPE_EDGE;
    this.track = ours ? { id: p.id, x: p.x, y: p.y, way: 'open' } : null;
  }

  move(p: SwipePoint): void {
    const t = this.track;
    if (t && t.id === p.id) lock(t, p);
  }

  /** A pointer went up: the step its swipe makes, or null. */
  end(p: SwipePoint): StackStep | null {
    this.down.delete(p.id);
    const t = this.track;
    if (!t || t.id !== p.id) return null;
    this.track = null;
    lock(t, p);
    return t.way === 'across' ? swipeStep(p.x - t.x, p.y - t.y) : null;
  }

  /** pointercancel (or the pile went away): the pointer is gone and nothing swipes. */
  cancel(p?: Pick<SwipePoint, 'id'>): void {
    if (p) this.down.delete(p.id);
    else this.down.clear();
    this.track = null;
  }
}

/** A finished movement of `dx`, `dy` px: the step it makes, or null if it isn't a clear sideways swipe. */
export function swipeStep(dx: number, dy: number): StackStep | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= SWIPE_RATIO * Math.abs(dy)) return null;
  return dx < 0 ? SWIPE_LEFT_STEP : ((-SWIPE_LEFT_STEP) as StackStep);
}

/** An arrow key on the pile: → as a swipe to the left, ← as a swipe to the right; anything else null. */
export function keyStep(key: string): StackStep | null {
  if (key === 'ArrowRight') return SWIPE_LEFT_STEP;
  if (key === 'ArrowLeft') return -SWIPE_LEFT_STEP as StackStep;
  return null;
}
