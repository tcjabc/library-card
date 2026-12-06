import { describe, expect, it } from 'vitest';
import { stackOrder } from '../compareStacks';
import { FAMILY } from '../stackFilter';
import {
  SWIPE_EDGE,
  SWIPE_LEFT_STEP,
  SWIPE_MIN,
  SwipeTracker,
  keyStep,
  sameBookStart,
  stackAfter,
  swipeStep,
  type SwipePoint,
} from '../stackSwipe';

// The Bookstack's swipe between stacks (src/staircase/stackSwipe.ts).

const readers = [{ id: 'ada' }, { id: 'bo' }, { id: 'pip' }, { id: 'sam' }];

describe('stackOrder and stackAfter: the overview’s order, no wrapping', () => {
  it('the family, then Me, then everyone else in order', () => {
    expect(stackOrder(readers, 'pip')).toEqual([FAMILY, 'pip', 'ada', 'bo', 'sam']);
    expect(stackOrder(readers, null)).toEqual([FAMILY, 'ada', 'bo', 'pip', 'sam']);
    expect(stackOrder(readers, 'stranger')).toEqual([FAMILY, 'ada', 'bo', 'pip', 'sam']);
    expect(stackOrder([], 'pip')).toEqual([FAMILY]);
  });

  it('next and previous, nothing past the first or the last stack', () => {
    const order = stackOrder(readers, 'pip');
    expect(stackAfter(order, FAMILY, 1)).toBe('pip');
    expect(stackAfter(order, 'pip', 1)).toBe('ada');
    expect(stackAfter(order, 'ada', -1)).toBe('pip');
    expect(stackAfter(order, FAMILY, -1)).toBeNull();
    expect(stackAfter(order, 'sam', 1)).toBeNull();
    expect(stackAfter(order, 'sam', -1)).toBe('bo');
  });

  it('a stack that isn’t in the order goes nowhere', () => {
    expect(stackAfter(stackOrder(readers, 'pip'), 'gone', 1)).toBeNull();
    expect(stackAfter([FAMILY], FAMILY, 1)).toBeNull();
  });
});

describe('sameBookStart: the same book number, by book index', () => {
  it('the same book on a pile that has it', () => {
    expect(sameBookStart(0, 10)).toBe(0); // book 1
    expect(sameBookStart(4, 10)).toBe(4); // book 5
    expect(sameBookStart(9, 10)).toBe(9); // book 10, the newest
  });

  it('clamped to the newest book of a smaller pile: book 60 of 72 lands on book 32 of 32', () => {
    expect(sameBookStart(59, 32)).toBe(31); // book 32
    expect(sameBookStart(59, 72)).toBe(59); // book 60
    expect(sameBookStart(200, 1)).toBe(0);
  });

  it('an empty pile has no book to open on; nothing known opens by the usual rule', () => {
    expect(sameBookStart(5, 0)).toBeNull();
    expect(sameBookStart(null, 10)).toBeNull();
    expect(sameBookStart(Number.NaN, 10)).toBeNull();
    expect(sameBookStart(3, Number.NaN)).toBeNull();
  });

  it('whole books, never below the first', () => {
    expect(sameBookStart(3.7, 10)).toBe(3);
    expect(sameBookStart(-2, 10)).toBe(0);
  });
});

describe('swipeStep and keyStep: one constant sets the direction', () => {
  it('a swipe to the left is the next stack, to the right the previous', () => {
    expect(SWIPE_LEFT_STEP).toBe(1);
    expect(swipeStep(-80, 5)).toBe(1);
    expect(swipeStep(80, -5)).toBe(-1);
  });

  it('too short, or not clearly sideways: nothing', () => {
    expect(swipeStep(-(SWIPE_MIN - 1), 0)).toBeNull();
    expect(swipeStep(-SWIPE_MIN, 0)).toBe(1);
    expect(swipeStep(-80, 40)).toBeNull(); // exactly 2×: not clearly sideways
    expect(swipeStep(-80, 39)).toBe(1);
    expect(swipeStep(0, 200)).toBeNull();
    expect(swipeStep(Number.NaN, 0)).toBeNull();
  });

  it('→ does what a swipe to the left does, ← a swipe to the right; other keys nothing', () => {
    expect(keyStep('ArrowRight')).toBe(SWIPE_LEFT_STEP);
    expect(keyStep('ArrowLeft')).toBe(-SWIPE_LEFT_STEP);
    expect(keyStep('ArrowUp')).toBeNull();
    expect(keyStep('Enter')).toBeNull();
  });
});

describe('SwipeTracker: which touches are swipes', () => {
  const at = (x: number, y: number, id = 1, type = 'touch', primary = id === 1): SwipePoint => ({ id, type, x, y, primary });
  /** A straight drag from (x0, y0) to (x1, y1) in a few moves. */
  const drag = (s: SwipeTracker, x0: number, y0: number, x1: number, y1: number, id = 1, type = 'touch') => {
    s.start(at(x0, y0, id, type));
    for (const f of [0.1, 0.3, 0.6]) s.move(at(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, id, type));
    return s.end(at(x1, y1, id, type));
  };

  it('a clear sideways drag is a swipe, either way', () => {
    expect(drag(new SwipeTracker(), 300, 400, 200, 410)).toBe(1);
    expect(drag(new SwipeTracker(), 100, 400, 220, 395)).toBe(-1);
  });

  it('a vertical drag (scrolling the pile) is never a swipe, even if it ends sideways', () => {
    expect(drag(new SwipeTracker(), 200, 500, 205, 200)).toBeNull();
    const s = new SwipeTracker();
    s.start(at(200, 400));
    s.move(at(202, 380)); // past the slop: vertical, for good
    s.move(at(120, 380));
    expect(s.end(at(60, 380))).toBeNull();
  });

  it('a diagonal drag is not a swipe', () => {
    expect(drag(new SwipeTracker(), 300, 400, 220, 340)).toBeNull();
  });

  it('a tap or a short slide is not a swipe', () => {
    expect(drag(new SwipeTracker(), 200, 400, 202, 401)).toBeNull();
    expect(drag(new SwipeTracker(), 200, 400, 170, 400)).toBeNull();
  });

  it('touches from the left edge are the browser’s (swipe back)', () => {
    expect(drag(new SwipeTracker(), SWIPE_EDGE - 1, 400, SWIPE_EDGE + 150, 400)).toBeNull();
    expect(drag(new SwipeTracker(), SWIPE_EDGE, 400, SWIPE_EDGE + 150, 400)).toBe(-1);
  });

  it('a mouse never swipes; a pen does', () => {
    expect(drag(new SwipeTracker(), 300, 400, 150, 400, 1, 'mouse')).toBeNull();
    expect(drag(new SwipeTracker(), 300, 400, 150, 400, 1, 'pen')).toBe(1);
  });

  it('a touch that starts somewhere blocked (a button, the overview) is not a swipe', () => {
    const s = new SwipeTracker();
    s.start(at(300, 400), true);
    s.move(at(200, 400));
    expect(s.end(at(150, 400))).toBeNull();
  });

  it('a second finger ends it (pinching comes later), and neither finger swipes', () => {
    const s = new SwipeTracker();
    s.start(at(300, 400, 1));
    s.move(at(280, 400, 1));
    s.start(at(100, 400, 2));
    s.move(at(150, 400, 1));
    expect(s.end(at(150, 400, 1))).toBeNull();
    s.move(at(250, 400, 2));
    expect(s.end(at(250, 400, 2))).toBeNull();
    // Both up: the next touch swipes again.
    expect(drag(s, 300, 400, 150, 400)).toBe(1);
  });

  it('pointercancel (the browser took the touch) ends it', () => {
    const s = new SwipeTracker();
    s.start(at(300, 400));
    s.move(at(250, 400));
    s.cancel({ id: 1 });
    expect(s.end(at(150, 400))).toBeNull();
    expect(drag(s, 300, 400, 150, 400)).toBe(1);
  });

  it('a lost pointerup doesn’t block the next swipe: a primary touch starts afresh', () => {
    const s = new SwipeTracker();
    s.start(at(300, 400, 7, 'touch', true)); // never lifted (missed)
    expect(drag(s, 300, 400, 150, 400, 8)).toBeNull(); // not primary: a second finger
    s.start(at(300, 400, 9, 'touch', true));
    s.move(at(200, 400, 9));
    expect(s.end(at(150, 400, 9))).toBe(1);
  });
});
