import { describe, expect, it } from 'vitest';
import { SWIPE_PX, swipeOf, tierForKey, tierPlaces, tierToward } from '../tiers';

describe('the two-tier shelf', () => {
  it('reads a swipe: far enough or quick enough, and mostly up or down (a diagonal fling scrolls the row)', () => {
    expect(swipeOf(0, SWIPE_PX, 400)).toBe('down');
    expect(swipeOf(4, -60, 500)).toBe('up');
    expect(swipeOf(0, SWIPE_PX - 1, 400)).toBeNull();
    // A quick flick, short.
    expect(swipeOf(2, 24, 40)).toBe('down');
    expect(swipeOf(0, 12, 10)).toBeNull();
    // Diagonal or sideways: the row's.
    expect(swipeOf(60, 70, 200)).toBeNull();
    expect(swipeOf(120, 10, 200)).toBeNull();
  });

  it('goes up to the Library (a swipe down, Up) and down to Mine (a swipe up, Down), and no further', () => {
    expect(tierToward('mine', 'down')).toBe('library');
    expect(tierToward('mine', 'up')).toBeNull();
    expect(tierToward('library', 'up')).toBe('mine');
    expect(tierToward('library', 'down')).toBeNull();
    expect(tierForKey('mine', 'ArrowUp')).toBe('library');
    expect(tierForKey('mine', 'ArrowDown')).toBeNull();
    expect(tierForKey('library', 'ArrowDown')).toBe('mine');
  });

  it('glides the rows: the Library comes down from above, Mine goes down out of view, and back', () => {
    expect(tierPlaces('mine', 'mine', 'library', 'start')).toEqual({ y: 0, shown: true });
    expect(tierPlaces('library', 'mine', 'library', 'start')).toEqual({ y: -1, shown: true });
    expect(tierPlaces('mine', 'mine', 'library', 'end')).toEqual({ y: 1, shown: true });
    expect(tierPlaces('library', 'mine', 'library', 'end')).toEqual({ y: 0, shown: true });
    expect(tierPlaces('mine', 'library', 'mine', 'start')).toEqual({ y: 1, shown: true });
    expect(tierPlaces('library', 'library', 'mine', 'end')).toEqual({ y: -1, shown: true });
    // At rest only the tier in view shows.
    expect(tierPlaces('library', 'mine', 'mine', 'end')).toEqual({ y: 0, shown: false });
    expect(tierPlaces('mine', 'mine', 'mine', 'end')).toEqual({ y: 0, shown: true });
  });
});
