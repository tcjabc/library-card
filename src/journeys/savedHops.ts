import type { Layout, Place, Traveller } from './paperScene';

/**
 * Saved hops, and where the traveller is as the page scrolls (pure, unit-tested; docs/journeys.md,
 * "Saved hops"). A hop is a confirmed read this device hasn't hopped yet: progress minus the seen step
 * (journeySeen.ts). Progress itself never waits for them.
 */

/** The step a screen opens at: the last one hopped; with nothing stored, wherever the reader is now. */
export const hoppedStep = (seen: number | null, progress: number): number => Math.min(seen ?? progress, progress);

/** How many hops are waiting. */
export const hopsWaiting = (seen: number | null, progress: number): number => progress - hoppedStep(seen, progress);

/** The page's scroll, in the world's own px: its first and last positions, and how far down the view its middle is. */
export interface PageRange {
  lo: number;
  hi: number;
  middle: number;
}

/** What each place is lined up by, down the world: the "Start" label, then every step's number. */
export const anchorsOf = (layout: Layout): number[] => [layout.start.y, ...Array.from({ length: layout.steps }, (_, i) => layout.disc(i + 1).y)];

type Knot = readonly [scroll: number, y: number];

/**
 * Which height of the world the traveller is level with at each scroll position. It's the view's
 * middle, except near an end the page can't centre: there it goes twice as fast, so it's at the very
 * end when the page is. A page too short for that moves it evenly from one end to the other.
 */
function knots({ lo, hi, middle }: PageRange, anchors: readonly number[]): Knot[] {
  const top = Math.min(anchors[0], anchors[anchors.length - 1]);
  const bottom = Math.max(anchors[0], anchors[anchors.length - 1]);
  const above = Math.max(0, lo + middle - top);
  const below = Math.max(0, bottom - hi - middle);
  const ends: [Knot, Knot] = [
    [lo, lo + middle - above],
    [hi, hi + middle + below],
  ];
  if (above + below >= hi - lo) return ends;
  return [ends[0], [lo + above, lo + above + middle], [hi - below, hi - below + middle], ends[1]];
}

/** `v` carried from one column of the knots to the other, held at their ends. */
function along(list: readonly Knot[], v: number, from: 0 | 1): number {
  const to = from ? 0 : 1;
  if (v <= list[0][from]) return list[0][to];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    if (v <= b[from]) return b[from] === a[from] ? b[to] : a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
  }
  return list[list.length - 1][to];
}

/** The least the page must scroll for each step before the traveller follows it (px): any less and it would dart about. */
const LEAST_PER_STEP = 12;
export const canFollow = ({ lo, hi }: PageRange, steps: number): boolean => hi - lo >= steps * LEAST_PER_STEP;

/** How far along the journey the page is (3.5: half way from step 3 to step 4). */
export function stepAtScroll(range: PageRange, anchors: readonly number[], scroll: number): number {
  const y = along(knots(range, anchors), scroll, 0);
  const down = anchors[anchors.length - 1] > anchors[0];
  const past = (a: number) => (down ? y >= a : y <= a);
  const last = anchors.length - 1;
  for (let i = last; i >= 0; i--) {
    if (past(anchors[i])) return i === last ? last : i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
  }
  return 0;
}

/** The scroll position that puts the traveller at a step: the step in the middle, or as near as the page goes. */
export const scrollAtStep = (range: PageRange, anchors: readonly number[], step: number): number => along(knots(range, anchors), anchors[step], 1);

export interface Spot extends Place {
  side: 1 | -1;
}

/** How far through a move to the next step the traveller turns to face that step's way. */
const TURNS_AT = 0.85;

/** Where the traveller is at any point of the journey, along its own path from step to step. */
export function pathOf(layout: Layout, { path }: Pick<Traveller, 'path'>): (at: number) => Spot {
  const known = new Map<number, Place[]>();
  return (at) => {
    const step = Math.min(layout.steps, Math.max(0, Math.floor(at)));
    const share = at - step;
    const from = layout.rest(step);
    if (step === layout.steps || share <= 0) return from;
    const to = layout.rest(step + 1);
    const points = known.get(step) ?? path(from, to);
    known.set(step, points);
    const p = share * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(p));
    const [a, b, part] = [points[i], points[i + 1], p - i];
    return { x: to.x + a.x + (b.x - a.x) * part, y: to.y + a.y + (b.y - a.y) * part, side: share < TURNS_AT ? from.side : to.side };
  };
}
