import { budgetDue, SLOW_FRAME_MS } from '../staircase/drawBudget';

/**
 * The paper Redwood's arithmetic (a proof, #/dev/redwood; pure, unit-tested; docs/journeys.md,
 * "Paper art"). The tree is as many identical segments as the journey has books, STEP px each, from
 * the forest floor up; everything else moves past it at its own speed. Sizes are CSS px and match
 * the pictures in scripts/bake-journeys/redwood.mjs.
 */

/** One book's stretch of trunk, with one branch. */
export const STEP = 104;
/** From the top of the page to the crown (room for the bar), the crown's height, and the ground's. */
const TOP_ROOM = 90;
export const CROWN_HEIGHT = 380;
export const GROUND = 196;
/** Where the first branch's perch is above the ground line, less half a step. */
const PERCH_LIFT = 14;
/** From the top branch's perch up to the crown picture's top. */
const CROWN_RISE = 426;

/** The lengths the page offers. */
export const LENGTHS = [3, 15, 30] as const;
export type PaperLength = (typeof LENGTHS)[number];

/** The whole tree's height, floor to crown. */
export const worldHeight = (steps: number): number => TOP_ROOM + CROWN_RISE + PERCH_LIFT + (steps - 0.5) * STEP + GROUND;

/** Where the ground line is, down from the top. */
export const groundY = (steps: number): number => worldHeight(steps) - GROUND;

/** Where step `step`'s perch is, down from the top (step 1 is the lowest). */
export const perchY = (step: number, steps: number): number => groundY(steps) - (step - 0.5) * STEP - PERCH_LIFT;

export const crownTop = (steps: number): number => perchY(steps, steps) - CROWN_RISE;

/** Which side of the trunk a step's branch is on: odd steps right, even left. */
export const sideOf = (step: number): 1 | -1 => (step % 2 ? 1 : -1);

/** Where the traveller's feet are at a step (0: the forest floor): px right of the trunk's middle, px down. */
export function restingPlace(step: number, steps: number): { x: number; y: number; side: 1 | -1 } {
  if (step <= 0) return { x: 104, y: groundY(steps) + 128, side: 1 };
  return { x: sideOf(step) * 106, y: perchY(step, steps) + 17, side: sideOf(step) };
}

/** A hop's path, as offsets from where it lands: up, over and down, at even times. */
export function hopPath(from: { x: number; y: number }, to: { x: number; y: number }, points = 12): { x: number; y: number }[] {
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  // The arc's own height, over the straight line between the two.
  const lift = 46 + Math.abs(dy) * 0.18;
  return Array.from({ length: points + 1 }, (_, i) => {
    const p = i / points;
    const rest = 1 - p;
    return { x: dx * rest + 0, y: dy * rest - lift * 4 * p * rest + 0 };
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The scroll position that shows a step a little below the middle of the view. */
export function scrollForStep(step: number, steps: number, viewHeight: number): number {
  return clamp(restingPlace(step, steps).y - viewHeight * 0.6, 0, Math.max(0, worldHeight(steps) - viewHeight));
}

/* Depth ---------------------------------------------------------------------- */

/** How fast each depth moves past, against the tree's 1. */
export const FACTORS = { sky: 0.06, far: 0.3, near: 0.45, butterfly: 1.18, close: 1.7 } as const;

/** The forest behind repeats every this many px, so its layer is one repeat taller than the view and never more. */
export const FOREST_REPEAT = 640;

/** How far a repeating layer has moved after climbing `climbed` px, brought back into one repeat. */
export function repeatOffset(climbed: number, factor: number): number {
  const moved = (climbed * factor) % FOREST_REPEAT;
  return moved < 0 ? moved + FOREST_REPEAT : moved;
}

/** Something that passes in front of the tree. */
export interface Passer {
  kind: 'butterfly-orange' | 'butterfly-blue' | 'close-left' | 'close-right';
  /** Its picture's side (px). */
  size: number;
  /** The scroll position at which it's half way up the view. */
  at: number;
  factor: number;
  /** Which way it crosses (a butterfly), or the edge it hangs from (close leaves). */
  side: 1 | -1;
}

/** Everything that passes in front of a tree this tall: a butterfly every four books or so, close leaves every seven. */
export function passers(steps: number): Passer[] {
  const list: Passer[] = [];
  const every = (books: number, first: number, add: (at: number, i: number) => void) => {
    for (let i = 0, step = first; step <= Math.max(steps, first); step += books, i++) add(perchY(Math.min(step, steps), steps) - 360, i);
  };
  every(3.7, 1.4, (at, i) => {
    const blue = i % 2 === 1;
    list.push({ kind: blue ? 'butterfly-blue' : 'butterfly-orange', size: blue ? 64 : 80, at, factor: FACTORS.butterfly, side: blue ? -1 : 1 });
  });
  every(6.5, 2.6, (at, i) => {
    const right = i % 2 === 1;
    list.push({ kind: right ? 'close-right' : 'close-left', size: 340, at, factor: FACTORS.close, side: right ? 1 : -1 });
  });
  return list;
}

/** Where a passer's middle is in the view at this scroll position, or null when none of it shows. */
export function passerPlace(p: Passer, scrollTop: number, width: number, height: number): { x: number; y: number } | null {
  const y = height / 2 + p.factor * (p.at - scrollTop);
  if (y < -p.size / 2 || y > height + p.size / 2) return null;
  // Close leaves hang from an edge, mostly off it: they never cover the traveller.
  if (p.factor === FACTORS.close) return { x: p.side < 0 ? 20 : width - 20, y };
  // A butterfly crosses while it goes by, within the tree's own width on a wide screen.
  const across = Math.min(width, 640);
  return { x: width / 2 + p.side * across * 0.42 * ((y / height) * 2 - 1), y };
}

/* Zoomed out ----------------------------------------------------------------- */

/** Zoomed out, the whole tree fits under the bar; a short one still shrinks, to show the forest round it. */
export const zoomScale = (steps: number, viewHeight: number, bar: number): number => clamp((viewHeight - bar) / (worldHeight(steps) - TOP_ROOM), 0.05, 0.6);

/* Motion levels --------------------------------------------------------------- */

/** Full; no close passes; no ambient motion either (hops and depth only); still. */
export const TIERS = ['full', 'no-close', 'no-ambient', 'still'] as const;
export type Tier = (typeof TIERS)[number];
/** The page's switch: one of the levels, or lowered by itself on slow frames. */
export type TierChoice = 'auto' | Tier;

/** The level now: still with reduced motion, else the choice, or for Auto what the frames have allowed. */
export function tierNow(choice: TierChoice, allowed: Tier, reducedMotion: boolean): Tier {
  if (reducedMotion) return 'still';
  return choice === 'auto' ? allowed : choice;
}

/** Frames measured since the last decision. */
export interface FrameCount {
  frames: number;
  ms: number;
}

/**
 * One more frame of `dt` ms. After about a second of them (the scenes' and the pile's rule,
 * drawBudget.budgetDue) it gives their average and whether that's slow, and the count starts again.
 */
export function countFrame(count: FrameCount, dt: number): { count: FrameCount; average?: number; slow?: boolean } {
  const next = { frames: count.frames + 1, ms: count.ms + dt };
  if (!budgetDue(next.ms, next.frames)) return { count: next };
  const average = next.ms / next.frames;
  return { count: { frames: 0, ms: 0 }, average, slow: average > SLOW_FRAME_MS };
}

/** One level down; never back up, and Still stays Still. */
export const lowerTier = (tier: Tier): Tier => TIERS[Math.min(TIERS.indexOf(tier) + 1, TIERS.length - 1)];
