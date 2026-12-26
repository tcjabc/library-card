import { PAYOFF_MS, type MovingPhase } from './finale';
import { crownTop, FACTORS, FOREST_REPEAT, hopPath, passerAt, perchY, restingPlace, worldHeight, zoomScale, type Passer, type Tier } from './paperScene';

/**
 * The paper finish's moves (pure, unit-tested; docs/journeys.md, "The finish"): the pan up the tree,
 * the squirrel's leap to the crown and the butterflies round it, and the zoom-out. PaperFinale.tsx
 * plays them; how long each lasts and what follows what is in finale.ts.
 */

/** "Well Done" in stars: the dusk comes, then the words, and they stay up till the end (ms). */
export const DUSK_MS = 700;
export const WORDS_AFTER_MS = 350;
export const WORDS_MS = 650;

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

/** The squirrel's hops up the whole tree in step with the pan, as offsets from the last step's resting place; and which way it faces. */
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

/**
 * The view's top at the pan's start (the forest floor) and end: the last perch low in the view with the
 * crown above it, or the tree standing on the view's bottom edge when all of it fits.
 */
export function panCamera(steps: number, viewHeight: number): { from: number; to: number } {
  const from = worldHeight(steps) - viewHeight;
  return { from, to: Math.min(from, Math.max(0, perchY(steps, steps) - viewHeight * 0.8)) };
}

/** Whether a passer is ever in the view between two scroll positions (it moves in a straight line). */
export function passesBy(p: Passer, from: number, to: number, width: number, height: number): boolean {
  const ys = [passerAt(p, from, width, height).y, passerAt(p, to, width, height).y];
  return Math.max(...ys) > -p.size / 2 && Math.min(...ys) < height + p.size / 2;
}

/* The payoff: the leap to the crown ------------------------------------------ */

/** The squirrel's feet on the very top of the crown: below the crown picture's top, at full size (px). */
const CROWN_PERCH = 40;
/** It gathers itself, then leaps; the view climbs with it. */
export const LEAP_AFTER_MS = 200;
export const LEAP_MS = 850;

/** Where the squirrel's feet are at the last step, from where they are on the crown. */
export function stepFromCrown(steps: number): { x: number; y: number } {
  const step = restingPlace(steps, steps);
  return { x: step.x, y: step.y - (crownTop(steps) + CROWN_PERCH) };
}

/** The leap from the last step to the crown, as offsets from the crown. */
export function leapStops(steps: number): Stop[] {
  const path = hopPath(stepFromCrown(steps), { x: 0, y: 0 });
  return path.map((p, i) => ({ offset: i / (path.length - 1), x: p.x, y: p.y }));
}

/** One butterfly of the burst: it leaves the crown as the squirrel lands and flies out this far (px), a little after the one before. */
export interface Burst {
  kind: 'butterfly-orange' | 'butterfly-blue';
  size: number;
  x: number;
  y: number;
  after: number;
}

const BURST = 8;
export const BURST_AFTER_MS = LEAP_AFTER_MS + LEAP_MS - 60;
export const BURST_MS = PAYOFF_MS - BURST_AFTER_MS - 140;

/** The butterflies that burst out round the squirrel: a fan over the crown, within the view. */
export function burst(width: number, feet: number): Burst[] {
  const across = Math.min(width / 2 - 48, 300);
  // Lower on a short view, so they stay in it.
  const up = Math.min(230, Math.max(90, feet - 40));
  return Array.from({ length: BURST }, (_, i) => {
    const angle = Math.PI * (-0.08 + (1.16 * i) / (BURST - 1));
    const far = i % 2 ? 0.8 : 1;
    const blue = i % 2 === 1;
    return { kind: blue ? 'butterfly-blue' : 'butterfly-orange', size: blue ? 64 : 80, x: -Math.cos(angle) * across * far, y: -40 - Math.sin(angle) * up * far, after: (i % 4) * 45 };
  });
}

/* The zoom-out --------------------------------------------------------------- */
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
  part: MovingPhase;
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

/** How many runs stay on screen. */
export const RUNS_KEPT = 8;

/** How fast each repeating forest moves. */
export const FOREST_FACTORS = [FACTORS.far, FACTORS.near] as const;
