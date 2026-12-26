import { budgetDue, budgetFrameMs, type Decor } from '../staircase/drawBudget';
import type { JourneyDirection, JourneyId } from './journeys';
import type { SceneMotionWhy } from './sceneBudget';

/**
 * The paper journeys' arithmetic (the journey screen, the finish and the developer pages; pure,
 * unit-tested; docs/journeys.md, "Paper art"). A journey is a tall world the page scrolls, one stretch
 * a book, with everything else moving past it at its own speed. What's in each world is its own scene
 * (src/screens/journeys/paper/<name>/scene.ts); what they all do with it is here. Sizes are CSS px and match
 * the pictures in scripts/bake-journeys.
 */

/** One book's stretch of the track. */
export const STEP = 104;
/** Below this many books the stretches widen, so a short journey still passes through every zone. */
const FULL_LENGTH = 8;
export const gapFor = (steps: number): number => (Math.max(steps, FULL_LENGTH) * STEP) / steps;

/** The lengths the developer pages offer. */
export const LENGTHS = [3, 5, 8, 15, 30] as const;
export type PaperLength = (typeof LENGTHS)[number];

export interface Place {
  x: number;
  y: number;
}

/** A picture in its place. Its size is the baked picture's own unless `w` and `h` say otherwise. */
export interface Piece {
  pic: string;
  /** Its middle, right of the track's middle (of the view's, for a layer's). */
  x?: number;
  /** Against the view's left (-1) or right edge instead, `x` px in from it. */
  edge?: 1 | -1;
  /** Its top. */
  y: number;
  w?: number;
  h?: number;
  /** Repeated across the whole view, or down its height `h` (from the bottom up). */
  tile?: 'x' | 'y';
  /** From `x` on to the view's right edge instead, repeated both ways. */
  onward?: boolean;
  /** Stretched across the whole view. */
  stretch?: boolean;
  flip?: boolean;
  /** It sways a little, hung from its top, at the levels with ambient motion. */
  sway?: boolean;
  /** Fine detail: gone while the world is zoomed out, where it would only shimmer. */
  near?: boolean;
  /** A colour (a token) going on below it, this many px. */
  fill?: { token: string; h: number };
}

/** A piece of a layer behind the track: placed by the view, not the world. */
export interface LayerPiece extends Omit<Piece, 'y'> {
  /** Its top, down from the view's top at the start of the journey; negative: up from its bottom. */
  top?: number;
  /** Or: at this share of the way (0 the start, 1 the finish end) its middle is `v` of the way down the view. */
  at?: number;
  v?: number;
  /** That place is its top, and it's repeated from there down to the end of a journey that goes down; `cap` is the picture just above it. */
  on?: { cap: string };
}

export interface Layer {
  /** How fast it moves past, against the track's 1. */
  factor: number;
  /** One picture repeated both ways: the layer is one repeat taller than the view and never more. */
  repeat?: { pic: string; width: number; period: number };
  pieces?: (steps: number) => LayerPiece[];
  /** Still there zoomed out (the open sky's own things). */
  air?: boolean;
}

/** Only in the zoomed-out view, fixed to it: `h` px high and at most `most` of the view, `up` of the view above its bottom edge (all shares). */
export interface WidePiece {
  pic: string;
  h: number;
  most: number;
  up?: number;
  /** Its middle, as a share of the view across; without it, repeated across. */
  x?: number;
}

/** Something that passes in front of the track. */
export interface Passer {
  pic: string;
  w: number;
  h: number;
  /** The scroll position at which it's half way down the view. */
  at: number;
  factor: number;
  /** Which way it crosses or drifts, or the edge it hangs from. */
  side: 1 | -1;
  /** Its middle: `edge` px in from its side's edge, or `x` px from the track's middle (never past the view's edges); else it crosses the view. */
  edge?: number;
  x?: number;
  /** How far it drifts sideways while it goes by, px either way. */
  drift?: number;
  /** A small movement of its own at the levels with ambient motion. */
  idle?: 'flutter' | 'bob';
  flip?: boolean;
}

/** What's fastest: large, close and blurred, over everything and first to go. */
export const CLOSE = 1.7;
export const isClose = (p: Pick<Passer, 'factor'>): boolean => p.factor === CLOSE;

/** Where the track's own things are at one length. */
export interface Layout {
  steps: number;
  /** The whole world's height. */
  height: number;
  /** A step's number: its middle. */
  disc: (step: number) => Place;
  /** Where the traveller rests at a step (0: the start), and which way it faces there. */
  rest: (step: number) => Place & { side: 1 | -1 };
  /** The "Start" label and the finish's: top middle. */
  start: Place;
  end: Place | null;
  /** The scenery, back to front: under the steps' own pictures and over them. */
  under: Piece[];
  over: Piece[];
  /** A step's own pictures, before and after it's read. */
  step: (step: number, read: boolean) => Piece[];
  /** Plain shapes, each there only `without` a picture: what's left if it's missing. */
  plain?: { track: { y: number; h: number; without: string }; ground: { y: number; without: string } };
  /** Where the payoff leaves the traveller. */
  finish: Place;
  /** The world's own top that stays in view zoomed out, and how much of the traveller stands above it. */
  zoom: { top: number; above: number };
}

/** Beside a step's number: from its middle, `x` px to the near edge on that side, and down to the top. */
export interface Beside {
  x: number;
  y: number;
  side: 1 | -1;
  /** `x` is to its middle instead (a label). */
  middle?: boolean;
}

export interface TravellerArt {
  pic: string;
  /** Its middle and its top, from where the traveller rests. */
  x: number;
  y: number;
  /** Over the avatar. */
  front?: boolean;
  /** Only at the start, on the way, or once the payoff is over. */
  when?: readonly TravellerPlace[];
  idle?: 'flicker';
}
export type TravellerPlace = 'start' | 'way' | 'finish';

export interface Traveller {
  art: readonly TravellerArt[];
  /** The reader's avatar: its middle, how big its disc is, and its letter size (else two thirds of that). */
  badge: { x: number; y: number; size: number; font?: number };
  /** The box that turns and breathes round its feet (px). */
  box: { x: number; y: number; w: number; h: number };
  /** From one place to the next, as offsets from where it ends, at even times. */
  path: (from: Place, to: Place, points?: number) => Place[];
  /** How much of each step's time it's on the move, in the finish's pan. */
  moving: number;
  /** It faces its place's side. */
  turns?: boolean;
  idle?: 'breathe' | 'bob';
  /** How high it stands above its place, and the least it shrinks to zoomed out. */
  height: number;
  least: number;
  /** Its size once the payoff is over. */
  grown?: number;
  emoji: string;
}

/** A piece the payoff brings in: from here to its place. */
export interface FinishPiece extends Piece {
  from: { x?: number; y?: number; scale?: number };
  after: number;
  ms: number;
  easing?: string;
  idle?: 'flutter';
}

export interface Payoff {
  /** The traveller's way from the last step to the finish. */
  after: number;
  ms: number;
  easing?: string;
  path: (from: Place, to: Place) => Place[];
  /** When its art changes to the finish's. */
  change?: number;
  /** What comes in, in the world, and stays. */
  stay?: (layout: Layout) => FinishPiece[];
  /** What bursts out round the traveller and is gone: `x` and `y` from its place, the piece's middle. */
  burst?: (viewWidth: number, feet: number) => FinishPiece[];
}

export interface PaperScene {
  theme: JourneyId;
  direction: JourneyDirection;
  layout: (steps: number) => Layout;
  cover: (step: number, layout: Layout) => Beside;
  /** `first`: it's the theme's own first label, which names what's at the start. */
  tag: (step: number, layout: Layout, first: boolean) => Beside;
  /** The sky's picture, and how many views tall it is: it slides by over the whole journey. */
  sky: { pic: string; span: number };
  layers: readonly Layer[];
  wide: readonly WidePiece[];
  passers: (layout: Layout) => Passer[];
  traveller: Traveller;
  payoff: Payoff;
  /** How far down the view the last step is when the pan ends; and what's kept clear past the traveller at the finish (px). */
  view: { last: number; lastY: (layout: Layout) => number; clear: number };
  /** Zoomed out: half the width kept free of loose stars (px at full size), and how far down they go (a share of the view; else 0.3). */
  stars: { half: number; down?: number };
  /** The tokens for the colour at the top of the picture: at the start, at the finish, and zoomed out. */
  top: { start: string; finish: string; wide: string };
  /** The tokens for what's left when a picture is missing: the sky, the ground and the track. */
  colours: { sky: string; ground: string; track: string };
  /** Dark mode's sheet, when it isn't the usual one. */
  dim?: string;
  /** A journey that goes down: the colour over the world's top, up behind the title block. */
  above?: string;
  /** A number's picture, when it isn't part of its step's: read and not. */
  numbers?: { read: string; unread: string };
  /** Pictures it can't do without; those only the zoomed-out view and the finish show; and those a finish never shows. */
  needed: readonly string[];
  later: readonly string[];
  unfinished: readonly string[];
}

const layouts = new WeakMap<PaperScene, Map<number, Layout>>();
/** A scene's layout at a length, worked out once. */
export function layoutOf(scene: PaperScene, steps: number): Layout {
  const known = layouts.get(scene) ?? new Map<number, Layout>();
  layouts.set(scene, known);
  const layout = known.get(steps) ?? scene.layout(steps);
  known.set(steps, layout);
  return layout;
}

/** A transform to a place (px), to a tenth of a pixel. */
export const move = (x: number, y: number): string => `translate3d(${Math.round(x * 10) / 10}px, ${Math.round(y * 10) / 10}px, 0)`;

/** Odd steps on the right, even on the left. */
export const sideOf = (step: number): 1 | -1 => (step % 2 ? 1 : -1);

/** A hop's path, as offsets from where it lands: up, over and down, at even times. */
export function hopPath(from: Place, to: Place, points = 12): Place[] {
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

/** Straight there, gathering speed and slowing down: a glide. */
export function glidePath(from: Place, to: Place, points = 12): Place[] {
  return Array.from({ length: points + 1 }, (_, i) => {
    const p = i / points;
    const rest = 1 - p * p * (3 - 2 * p);
    return { x: (from.x - to.x) * rest + 0, y: (from.y - to.y) * rest + 0 };
  });
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The scroll position that shows a step a little below the middle of the view. */
export function scrollForStep(scene: PaperScene, step: number, steps: number, viewHeight: number): number {
  const layout = layoutOf(scene, steps);
  return clamp(layout.rest(step).y - viewHeight * 0.6, 0, Math.max(0, layout.height - viewHeight));
}

/* Depth ---------------------------------------------------------------------- */

/** The scroll position at a journey's start. */
const startTop = (scene: PaperScene, steps: number, viewHeight: number): number => (scene.direction === 'up' ? layoutOf(scene, steps).height - viewHeight : 0);

/** How far the view has gone from the start (px): up is positive. */
export function climbedAt(scene: PaperScene, scrollTop: number, steps: number, viewHeight: number): number {
  const climbed = startTop(scene, steps, viewHeight) - scrollTop;
  return scene.direction === 'up' ? Math.max(0, climbed) : Math.min(0, climbed);
}

/** How far a repeating layer has moved after climbing `climbed` px, brought back into one repeat. */
export function repeatOffset(climbed: number, factor: number, period: number): number {
  const moved = (climbed * factor) % period;
  return moved < 0 ? moved + period : moved + 0;
}

/** Where a layer is (px down) after climbing this far. */
export const layerAt = (layer: Layer, climbed: number): number => (layer.repeat ? repeatOffset(climbed, layer.factor, layer.repeat.period) : climbed * layer.factor + 0);

/** Where the tall sky is (px down) at this scroll position: from one of its ends to the other over the whole journey. */
export function skyAt(scene: PaperScene, scrollTop: number, steps: number, viewHeight: number): number {
  const range = layoutOf(scene, steps).height - viewHeight;
  const share = range > 0 ? clamp(scrollTop / range, 0, 1) : scene.direction === 'up' ? 1 : 0;
  return -(scene.sky.span - 1) * viewHeight * share + 0;
}

/** How far down a piece goes that carries `on` from `top` to the end of a journey going down: whole repeats, so its top is where the picture starts. */
export function onDown(scene: PaperScene, layer: Layer, top: number, repeat: number, steps: number, viewHeight: number): number {
  const end = viewHeight + Math.max(0, layoutOf(scene, steps).height - viewHeight) * layer.factor;
  return Math.max(1, Math.ceil((end - top) / repeat)) * repeat;
}

/** The top of a layer's piece `h` px high, inside its layer. */
export function layerTop(scene: PaperScene, layer: Layer, piece: LayerPiece, h: number, steps: number, viewHeight: number): number {
  if (piece.top !== undefined) return piece.top < 0 ? viewHeight + piece.top : piece.top;
  const range = Math.max(0, layoutOf(scene, steps).height - viewHeight);
  const climbed = (scene.direction === 'up' ? 1 : -1) * range * (piece.at ?? 0);
  return viewHeight * (piece.v ?? 0.5) - h / 2 - climbed * layer.factor;
}

/**
 * Where a passer's middle is at this scroll position, in the view or out of it: a straight line as the
 * page scrolls. `centre` is the track's middle across the view (beside its title block it isn't the view's).
 */
export function passerAt(p: Passer, scrollTop: number, width: number, height: number, centre = width / 2): Place {
  const y = height / 2 + p.factor * (p.at - scrollTop);
  const along = (y / height) * 2 - 1;
  const drift = p.drift ? p.side * p.drift * along : 0;
  if (p.edge !== undefined) return { x: (p.side < 0 ? p.edge : width - p.edge) + drift, y };
  if (p.x !== undefined) {
    return { x: clamp(centre + p.x, p.w * 0.3, width - p.w * 0.3) + drift, y };
  }
  // It crosses while it goes by, within the track's own width on a wide screen.
  return { x: width / 2 + p.side * Math.min(width, 640) * 0.42 * along, y };
}

/** Where a passer's middle is in the view at this scroll position, or null when none of it shows. */
export function passerPlace(p: Passer, scrollTop: number, width: number, height: number, centre?: number): Place | null {
  const at = passerAt(p, scrollTop, width, height, centre);
  return at.y < -p.h / 2 || at.y > height + p.h / 2 ? null : at;
}

/* Zoomed out ----------------------------------------------------------------- */

/** Zoomed out, the whole world fits under the bar; a short one still shrinks, to show what's round it. */
export function zoomScale(scene: PaperScene, steps: number, viewHeight: number, bar: number): number {
  const { height, zoom } = layoutOf(scene, steps);
  return clamp((viewHeight - bar) / (height - zoom.top), 0.05, 0.6);
}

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

/** The highest level each Sky decoration setting allows on a journey screen. */
const CEILINGS: Record<Decor, Tier> = { full: 'full', reduced: 'no-ambient', none: 'still' };
export const tierCeiling = (setting: Decor): Tier => CEILINGS[setting];

/** The lesser of two levels. */
export const minTier = (a: Tier, b: Tier): Tier => (TIERS.indexOf(a) >= TIERS.indexOf(b) ? a : b);

/**
 * A journey screen's level: the least of what the Sky decoration setting and this visit's frames
 * allow, or Still with reduced motion; and why (the setting first when they tie).
 */
export function visitTier(setting: Decor, allowed: Tier, reducedMotion: boolean): { tier: Tier; why: SceneMotionWhy } {
  const ceiling = tierCeiling(setting);
  const tier = reducedMotion ? 'still' : minTier(ceiling, allowed);
  if (tier === ceiling) return { tier, why: 'setting' };
  return { tier, why: reducedMotion ? 'motion' : 'slow' };
}

/**
 * Frames averaging longer than this (ms) lower a paper scene's level. The paper scenes only: at 30
 * books the G Pad averaged 25.1 ms at Full and looked smooth (2026-12-26), which the pile's and the
 * other scenes' limit (drawBudget.SLOW_FRAME_MS, 22) would have lowered.
 */
export const PAPER_SLOW_FRAME_MS = 30;

/** Frames measured since the last decision. */
export interface FrameCount {
  frames: number;
  ms: number;
  /** The time the limit hears: more than `ms` with the developer tools' "Pretend slow frames". */
  cost: number;
}

export const NO_FRAMES: FrameCount = { frames: 0, ms: 0, cost: 0 };

/**
 * One more frame of `dt` ms. After about a second of them (the scenes' and the pile's rule,
 * drawBudget.budgetDue) it gives their average and whether that's slow (over PAPER_SLOW_FRAME_MS),
 * and the count starts again.
 */
export function countFrame(count: FrameCount, dt: number, pretendSlow = false): { count: FrameCount; average?: number; slow?: boolean } {
  const next = { frames: count.frames + 1, ms: count.ms + dt, cost: count.cost + budgetFrameMs(dt, pretendSlow) };
  if (!budgetDue(next.ms, next.frames)) return { count: next };
  return { count: NO_FRAMES, average: next.ms / next.frames, slow: next.cost / next.frames > PAPER_SLOW_FRAME_MS };
}

/** One level down; never back up, and Still stays Still. */
export const lowerTier = (tier: Tier): Tier => TIERS[Math.min(TIERS.indexOf(tier) + 1, TIERS.length - 1)];
