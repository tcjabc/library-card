import { describe, expect, it } from 'vitest';
import { swipeTravel, swipeWay, toastLift, toastSwipeCloses } from '../toastPlace';

// 1.50.2: a toast never covers a sheet's pinned footer, and can be swiped away.

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

describe('toastLift (390 × 844, the toast 100 px tall at the bottom)', () => {
  const usual = box(16, 728, 374, 828);

  it('is 0 with nothing in the way', () => {
    expect(toastLift(usual, 844, [])).toBe(0);
    expect(toastLift(usual, 844, [box(0, 500, 390, 600)])).toBe(0);
  });

  it('starts the toast above a footer it would cover', () => {
    expect(toastLift(usual, 844, [box(0, 760, 390, 844)])).toBe(84);
  });

  it('goes above the highest of several', () => {
    expect(toastLift(usual, 844, [box(0, 780, 390, 844), box(0, 740, 390, 780)])).toBe(104);
  });

  it('stays put beside a footer it doesn’t reach, or one that isn’t shown', () => {
    expect(toastLift(usual, 844, [box(374, 760, 390, 844)])).toBe(0);
    expect(toastLift(usual, 844, [box(0, 0, 0, 0)])).toBe(0);
  });

  it('clears a celebration’s Next only where the whole toast fits above it', () => {
    expect(toastLift(usual, 844, [{ ...box(100, 740, 290, 800), ifRoom: true }])).toBe(104);
    const low = box(16, 97, 429, 197);
    expect(toastLift(low, 213, [{ ...box(100, 120, 340, 180), ifRoom: true }])).toBe(0);
    // A footer always is.
    expect(toastLift(low, 213, [box(0, 150, 445, 213)])).toBe(63);
  });

  it('goes above a soft keyboard, and above a footer standing on it', () => {
    expect(toastLift(usual, 844, [], 300)).toBe(300);
    expect(toastLift(usual, 844, [box(0, 460, 390, 544)], 300)).toBe(384);
  });
});

describe('swiping a toast away', () => {
  it('knows the way once past the tap slop; up is none', () => {
    expect(swipeWay(3, -4)).toBeNull();
    expect(swipeWay(-20, 5)).toBe('left');
    expect(swipeWay(20, 5)).toBe('right');
    expect(swipeWay(4, 20)).toBe('down');
    expect(swipeWay(4, -20)).toBe('none');
  });

  it('moves only its own way', () => {
    expect(swipeTravel('left', -50, 30)).toBe(50);
    expect(swipeTravel('left', 50, 30)).toBe(0);
    expect(swipeTravel('right', 50, 30)).toBe(50);
    expect(swipeTravel('down', 50, 30)).toBe(30);
    expect(swipeTravel('none', 50, -30)).toBe(0);
  });

  it('closes far enough or with a flick, not after a small slow drag or upwards', () => {
    const size = { width: 358, height: 90 };
    expect(toastSwipeCloses('left', 130, 0, size)).toBe(true);
    expect(toastSwipeCloses('left', 40, 0.05, size)).toBe(false);
    expect(toastSwipeCloses('right', 40, 2, size)).toBe(true);
    expect(toastSwipeCloses('down', 40, 0, size)).toBe(true);
    expect(toastSwipeCloses('none', 0, 5, size)).toBe(false);
  });
});
