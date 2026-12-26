import { crownTop, FACTORS, finaleCamera, FOREST_REPEAT, hopPath, passerAt, restingPlace, worldHeight, zoomScale, type Passer, type Tier } from './paperScene';

/**
 * The rough pan and zoom-out "Play pan" and "Play zoom-out" try out on #/dev/redwood (pure,
 * unit-tested; docs/journeys-paper-plan.md, "The finish flow"), to measure them on the slowest
 * tablet before the finish flow is built. No journey screen or finale uses this.
 */

/** The pan's time at the shortest and the longest journey (ms), and those journeys' books. */
const PAN = { short: 3000, long: 6000, from: 5, to: 30 } as const;
export const ZOOM_OUT_MS = 1500;
/** "Well Done" in stars: the dusk comes, then the words, and they stay up till the end (ms). */
export const STARS_MS = 2500;
export const DUSK_MS = 700;
export const WORDS_AFTER_MS = 350;
export const WORDS_MS = 650;

export function panMs(steps: number): number {
  const share = Math.min(1, Math.max(0, (steps - PAN.from) / (PAN.to - PAN.from)));
  return Math.round(PAN.short + share * (PAN.long - PAN.short));
}

/** A place at a share (0 to 1) of a move. */
export interface Stop {
  offset: number;
  x: number;
  y: number;
}

/**
 * A repeating layer's way (px down) while the view climbs from `from` to `to` (scroll positions): at
 * each repeat's end it jumps back to the start, where the picture is the same.
 */
export function repeatStops(from: number, to: number, steps: number, viewHeight: number, factor: number): Stop[] {
  const lowest = worldHeight(steps) - viewHeight;
  const start = Math.max(0, lowest - from) * factor;
  const end = Math.max(0, lowest - to) * factor;
  const first = Math.floor(start / FOREST_REPEAT);
  const stops: Stop[] = [{ offset: 0, x: 0, y: start - first * FOREST_REPEAT }];
  let round = first;
  while ((round + 1) * FOREST_REPEAT < end) {
    const offset = ((round + 1) * FOREST_REPEAT - start) / (end - start);
    stops.push({ offset, x: 0, y: FOREST_REPEAT }, { offset, x: 0, y: 0 });
    round++;
  }
  stops.push({ offset: 1, x: 0, y: end - round * FOREST_REPEAT });
  return stops;
}

/** How much of each step's time the squirrel is in the air; it rests on the branch for the rest. */
const IN_AIR = 0.82;
const HOP_POINTS = 6;

/** The squirrel's hops up the whole tree in step with the pan, as offsets from its last resting place; and which way it faces. */
export function climbStops(steps: number): { body: Stop[]; facing: { offset: number; side: 1 | -1 }[] } {
  const top = restingPlace(steps, steps);
  const body: Stop[] = [];
  const facing: { offset: number; side: 1 | -1 }[] = [];
  for (let step = 1; step <= steps; step++) {
    const from = restingPlace(step - 1, steps);
    const to = restingPlace(step, steps);
    const at = (p: number) => (step - 1 + p) / steps;
    hopPath(from, to, HOP_POINTS).forEach((p, i) => body.push({ offset: at((i / HOP_POINTS) * IN_AIR), x: to.x + p.x - top.x, y: to.y + p.y - top.y }));
    // It looks where it's going, and turns round once it's there.
    facing.push({ offset: at(0), side: from.side }, { offset: at(IN_AIR), side: from.side }, { offset: at(IN_AIR), side: to.side });
  }
  body.push({ offset: 1, x: 0, y: 0 });
  facing.push({ offset: 1, side: top.side });
  return { body, facing };
}

/** The view's top at the pan's start (the forest floor) and end (the crown, as the finale's). */
export function panCamera(steps: number, viewHeight: number): { from: number; to: number } {
  return { from: worldHeight(steps) - viewHeight, to: finaleCamera(steps, viewHeight).to };
}

/** Whether a passer is ever in the view between two scroll positions (it moves in a straight line). */
export function passesBy(p: Passer, from: number, to: number, width: number, height: number): boolean {
  const ys = [passerAt(p, from, width, height).y, passerAt(p, to, width, height).y];
  return Math.max(...ys) > -p.size / 2 && Math.min(...ys) < height + p.size / 2;
}

/* The zoom-out --------------------------------------------------------------- */

/** The squirrel's feet on the very top of the crown: below the crown picture's top, at full size (px). */
const CROWN_PERCH = 40;
/** The squirrel above its feet, and the least it shrinks to, so it stays easy to see. */
const SQUIRREL_HEIGHT = 134;
export const SQUIRREL_LEAST = 0.42;
/** Clear above the squirrel on the crown when the zoom-out starts (px). */
const HEADROOM = 36;

export interface Placed {
  y: number;
  scale: number;
}

/** Where the tree (its top left) and the squirrel's feet are when the zoom-out starts and ends, `bar` px kept clear. */
export function zoomPlan(steps: number, viewHeight: number, bar: number): { top: number; tree: [Placed, Placed]; squirrel: [Placed, Placed] } {
  const height = worldHeight(steps);
  const feet = crownTop(steps) + CROWN_PERCH;
  // The squirrel on the crown in full view, and never a gap under the tree.
  const top = Math.min(panCamera(steps, viewHeight).to, height - viewHeight, feet - SQUIRREL_HEIGHT - HEADROOM);
  const scale = zoomScale(steps, viewHeight, bar + SQUIRREL_HEIGHT * SQUIRREL_LEAST);
  const end = { y: viewHeight - height * scale, scale };
  return {
    top,
    tree: [{ y: -top, scale: 1 }, end],
    squirrel: [
      { y: feet - top, scale: 1 },
      { y: end.y + feet * scale, scale: Math.max(SQUIRREL_LEAST, scale) },
    ],
  };
}

/** The words' box in the view: as wide as fits, over the trunk's middle (the picture is 360 x 296), and under the squirrel's `feet` on a short tree. */
export function wordsBox(width: number, height: number, feet: number): { width: number; height: number; top: number } {
  const wide = Math.min(width * 0.92, 468, height * 0.55 * (360 / 296));
  const tall = (wide * 296) / 360;
  return { width: wide, height: tall, top: Math.min(Math.max(height * 0.34, feet + 12), height - tall - 12) };
}

/* Measuring ------------------------------------------------------------------ */

/** What's timed on its own: the pan, the zoom-out, and the words after it. */
export type MovePart = 'pan' | 'zoom' | 'stars';

export interface PartFrames {
  frames: number;
  ms: number;
  slowest: number;
  from: Tier;
  to: Tier;
}

/** One part's frames: `null` when nothing moved (Still). */
export interface MoveRun {
  id: number;
  part: MovePart;
  steps: number;
  width: number;
  height: number;
  average: number | null;
  slowest: number | null;
  from: Tier;
  to: Tier;
}

export const startPart = (tier: Tier): PartFrames => ({ frames: 0, ms: 0, slowest: 0, from: tier, to: tier });
export const addFrame = (part: PartFrames, dt: number, tier: Tier): PartFrames => ({ ...part, frames: part.frames + 1, ms: part.ms + dt, slowest: Math.max(part.slowest, dt), to: tier });

/** Which part of a move is under way this long (ms) after it started. */
export const partAt = (move: 'pan' | 'zoom', elapsed: number): MovePart => (move === 'pan' ? 'pan' : elapsed <= ZOOM_OUT_MS ? 'zoom' : 'stars');

/** How many runs stay on screen. */
export const RUNS_KEPT = 6;

/** How fast each repeating forest moves. */
export const FOREST_FACTORS = [FACTORS.far, FACTORS.near] as const;
