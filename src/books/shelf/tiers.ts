/**
 * The two-tier spine shelf (prototype, #/dev/shelf; TwoTierShelf.tsx): My Bookshelf below, the
 * Library above it. Pure, unit-tested: which way a swipe goes, and where each tier stands as the
 * rows glide from one to the other.
 */

export type Tier = 'mine' | 'library';

/** Top to bottom, as they stand: the Library above, My Bookshelf below. */
export const TIERS: readonly Tier[] = ['library', 'mine'];

/** A vertical swipe this far (px) switches tiers… */
export const SWIPE_PX = 48;
/** …or a quick flick: at least this far (px), at least this fast (px/ms). */
export const FLICK_PX = 16;
export const FLICK_SPEED = 0.45;
/** The vertical move must be this many times the sideways one (a diagonal fling scrolls the row). */
export const DOMINANCE = 1.4;

/**
 * A finished swipe (`dx`, `dy` px from where it started, over `ms`): 'down', 'up' or nothing.
 * Down (the finger moves down, the shelf above comes into view) goes to the Library, up to Mine.
 */
export function swipeOf(dx: number, dy: number, ms: number): 'down' | 'up' | null {
  const y = Math.abs(dy);
  if (y < FLICK_PX || y < Math.abs(dx) * DOMINANCE) return null;
  const quick = ms > 0 && y / ms >= FLICK_SPEED;
  if (y < SWIPE_PX && !quick) return null;
  return dy > 0 ? 'down' : 'up';
}

/** The tier a swipe (or Up / Down) goes to from `from`, if there is one that way. */
export function tierToward(from: Tier, way: 'down' | 'up'): Tier | null {
  // A swipe down brings the shelf above into view; the Up key goes up a shelf too.
  if (way === 'down') return from === 'mine' ? 'library' : null;
  return from === 'library' ? 'mine' : null;
}

/** The tier the Up or Down key goes to (Up: the Library, above; Down: Mine). */
export function tierForKey(from: Tier, key: 'ArrowUp' | 'ArrowDown'): Tier | null {
  return tierToward(from, key === 'ArrowUp' ? 'down' : 'up');
}

/** Where a tier stands (its share of the view's height, -1 above, 1 below) and whether it shows. */
export interface TierPlace {
  y: number;
  shown: boolean;
}

/**
 * Each tier's place as the rows glide from `from` to `to`: at the start (the new tier just out of
 * view on its side) and at the end (the old one gone out the other side). At rest only one shows.
 */
export function tierPlaces(tier: Tier, from: Tier, to: Tier, stage: 'start' | 'end'): TierPlace {
  if (from === to || (tier !== from && tier !== to)) return { y: 0, shown: tier === to };
  // The Library stands above: going up to it, it comes down into view and Mine goes down out of it.
  const side = (t: Tier) => (TIERS.indexOf(t) < TIERS.indexOf(from === t ? to : from) ? -1 : 1);
  if (stage === 'start') return tier === from ? { y: 0, shown: true } : { y: side(tier), shown: true };
  return tier === to ? { y: 0, shown: true } : { y: side(tier), shown: true };
}
