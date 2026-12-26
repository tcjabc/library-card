import type { MovingPhase } from './finale';
import { clamp, climbedAt, layoutOf, passerAt, type Layer, type PaperScene, type Passer, type Place, type Tier } from './paperScene';

/**
 * The paper finish's moves (pure, unit-tested; docs/journeys.md, "The finish"): the pan along the whole
 * journey, the payoff, and the zoom-out. PaperFinale.tsx plays them; how long each lasts and what
 * follows what is in finale.ts.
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

/** A path's places at even times. */
export const evenly = (path: readonly Place[]): Stop[] => path.map((p, i) => ({ offset: i / (path.length - 1), x: p.x, y: p.y }));

/**
 * A layer's way (px down) while the view goes from `from` to `to` (scroll positions). A repeating one
 * jumps back at each repeat's end to the start, where the picture is the same.
 */
export function layerStops(scene: PaperScene, layer: Layer, from: number, to: number, steps: number, viewHeight: number): Stop[] {
  const start = climbedAt(scene, from, steps, viewHeight) * layer.factor + 0;
  const end = climbedAt(scene, to, steps, viewHeight) * layer.factor + 0;
  if (!layer.repeat) return [{ offset: 0, x: 0, y: start }, { offset: 1, x: 0, y: end }];
  const { period } = layer.repeat;
  // Upwards it runs from 0 to the period; downwards from the period to 0.
  const up = end >= start;
  let round = up ? Math.floor(start / period) : Math.ceil(start / period) - 1;
  const stops: Stop[] = [{ offset: 0, x: 0, y: start - round * period }];
  for (;;) {
    const edge = up ? (round + 1) * period : round * period;
    if (up ? edge >= end : edge <= end) break;
    const offset = (edge - start) / (end - start);
    stops.push({ offset, x: 0, y: up ? period : 0 }, { offset, x: 0, y: up ? 0 : period });
    round += up ? 1 : -1;
  }
  stops.push({ offset: 1, x: 0, y: end - round * period });
  return stops;
}

const HOP_POINTS = 6;

/** The traveller's way along the whole journey in step with the pan, as offsets from the last step's resting place; and which way it faces. */
export function climbStops(scene: PaperScene, steps: number): { body: Stop[]; facing: { offset: number; side: 1 | -1 }[] } {
  const { rest } = layoutOf(scene, steps);
  const { path, moving } = scene.traveller;
  const top = rest(steps);
  const body: Stop[] = [];
  const facing: { offset: number; side: 1 | -1 }[] = [];
  for (let step = 1; step <= steps; step++) {
    const from = rest(step - 1);
    const to = rest(step);
    const at = (p: number) => (step - 1 + p) / steps;
    path(from, to, HOP_POINTS).forEach((p, i) => body.push({ offset: at((i / HOP_POINTS) * moving), x: to.x + p.x - top.x, y: to.y + p.y - top.y }));
    // It looks where it's going, and turns round once it's there.
    facing.push({ offset: at(0), side: from.side }, { offset: at(moving), side: from.side }, { offset: at(moving), side: to.side });
  }
  body.push({ offset: 1, x: 0, y: 0 });
  facing.push({ offset: 1, side: top.side });
  return { body, facing };
}

/**
 * The view's top at the pan's start and end: the last step where the scene wants it with the finish
 * past it, or the world standing on the view's edge when all of it fits. Going down, a short view
 * starts a little lower, where the traveller is.
 */
export function panCamera(scene: PaperScene, steps: number, viewHeight: number): { from: number; to: number } {
  const layout = layoutOf(scene, steps);
  const most = layout.height - viewHeight;
  const last = Math.max(0, scene.view.lastY(layout) - viewHeight * scene.view.last);
  return scene.direction === 'up' ? { from: most, to: Math.min(most, last) } : { from: Math.max(0, layout.rest(0).y - viewHeight * 0.92), to: clamp(last, 0, Math.max(0, most)) };
}

/** Whether a passer is ever in the view between two scroll positions (it moves in a straight line). */
export function passesBy(p: Passer, from: number, to: number, width: number, height: number): boolean {
  const ys = [passerAt(p, from, width, height).y, passerAt(p, to, width, height).y];
  return Math.max(...ys) > -p.h / 2 && Math.min(...ys) < height + p.h / 2;
}

/** Where the last step's resting place is, from where the payoff leaves the traveller. */
export function stepFromFinish(scene: PaperScene, steps: number): Place {
  const { rest, finish } = layoutOf(scene, steps);
  const last = rest(steps);
  return { x: last.x - finish.x, y: last.y - finish.y };
}

/* The zoom-out --------------------------------------------------------------- */

export interface Placed {
  y: number;
  scale: number;
}

/** Where the world (its top middle) and the traveller's feet are when the zoom-out starts and ends, `bar` px kept clear. */
export function zoomPlan(scene: PaperScene, steps: number, viewHeight: number, bar: number): { top: number; world: [Placed, Placed]; traveller: [Placed & { x: number }, Placed & { x: number }] } {
  const { height, finish, zoom } = layoutOf(scene, steps);
  const { least, grown = 1 } = scene.traveller;
  const { to } = panCamera(scene, steps, viewHeight);
  // The traveller at the finish in full view, and never a gap past the world's edge.
  const top = scene.direction === 'up' ? Math.min(to, height - viewHeight, finish.y - scene.view.clear) : Math.max(to, Math.min(height - viewHeight, finish.y + scene.view.clear - viewHeight));
  const scale = clamp((viewHeight - bar - zoom.above * least) / (height - zoom.top), 0.05, 0.6);
  const end = { y: viewHeight - height * scale, scale };
  return {
    top,
    world: [{ y: -top, scale: 1 }, end],
    traveller: [
      { x: finish.x, y: finish.y - top, scale: grown },
      { x: finish.x * scale, y: end.y + finish.y * scale, scale: Math.max(least, scale * grown) },
    ],
  };
}

/**
 * The words' box in the view: as wide as fits (the picture is 360 x 296), and clear of the traveller:
 * under its `feet` at the top of a journey, over its `head` at the bottom of one.
 */
export function wordsBox(width: number, height: number, { feet, head }: { feet?: number; head?: number }): { width: number; height: number; top: number } {
  const room = head === undefined ? Infinity : (head - 24) * (360 / 296);
  const wide = Math.min(width * 0.92, 468, height * 0.55 * (360 / 296), room);
  const tall = (wide * 296) / 360;
  const top = head === undefined ? Math.max(height * 0.34, (feet ?? 0) + 12) : Math.min(height * 0.24, head - tall - 12);
  return { width: wide, height: tall, top: Math.min(top, height - tall - 12) };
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
