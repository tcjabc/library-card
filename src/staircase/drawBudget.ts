/**
 * How much the canvas book stack draws each frame (pure, unit-tested): which books, how much
 * detail on their page edges, when the dev overlays redraw, how much decor (clouds), and at what
 * resolution.
 */
import type { ProjectedFace } from './stackProjection';

// ---- Which books ----

/** Books drawn past the last one on screen, each way. */
export const FAN_SPARE = 1;
/** Never more than this many books either side of the centre one. */
export const FAN_CAP = 14;

/**
 * The books to draw, as [start, end) indexes (oldest first): outwards from the centre book while
 * they're on screen, plus `spare` more each way, at most `cap` either side. Books further from
 * the centre are further up or down the screen, so the first one off screen ends each side.
 */
export function visibleRange(
  centre: number,
  count: number,
  onScreen: (index: number) => boolean,
  spare: number = FAN_SPARE,
  cap: number = FAN_CAP,
): { start: number; end: number } {
  if (count <= 0) return { start: 0, end: 0 };
  const c = Math.min(count - 1, Math.max(0, Math.round(centre)));
  const reach = (direction: 1 | -1) => {
    let extra = 0;
    let n = 0;
    let off = false;
    for (let k = 1; k <= cap; k++) {
      const i = c + direction * k;
      if (i < 0 || i >= count) break;
      if (!off && !onScreen(i)) off = true;
      if (off) {
        if (extra >= spare) break;
        extra += 1;
      }
      n = k;
    }
    return n;
  };
  return { start: c - reach(-1), end: c + reach(1) + 1 };
}

/** The top and bottom (px) of a book's faces on screen (no allocation per corner: it runs every frame). */
export function faceSpan(faces: readonly ProjectedFace[]): { top: number; bottom: number } {
  let top = Infinity;
  let bottom = -Infinity;
  for (const f of faces) {
    const y0 = f.origin.y;
    const lo = y0 + Math.min(0, f.u.y) + Math.min(0, f.v.y);
    const hi = y0 + Math.max(0, f.u.y) + Math.max(0, f.v.y);
    if (lo < top) top = lo;
    if (hi > bottom) bottom = hi;
  }
  return { top, bottom };
}

// ---- Page-edge detail ----

/** The page lines' range when slow frames have cut it back ('near'; the only range up to 1.17.0): books from the camera. */
export const LOD_DISTANCE = 4;
/** Page faces thinner than this on screen (px) are drawn flat, without lines. */
export const LOD_MIN_PX = 6;
/** Past its range the lines fade out over this many books, instead of stopping at once. */
export const PAGE_FADE_BOOKS = 2.5;
/** …and from LOD_MIN_PX they fade in over this many px of face thickness, as a book turns its side towards you. */
export const PAGE_THIN_FADE_PX = 3;

/** How far the page lines reach: every book drawn, or (cut back for slow frames, this visit) the few nearest the eye line. */
export type PageLines = 'all' | 'near';
/** Books from the camera with full lines, by level: every drawn book (the draw window's cap) or LOD_DISTANCE. */
export const PAGE_RANGE: Record<PageLines, number> = { all: FAN_CAP, near: LOD_DISTANCE };
/** When the range is cut back it shrinks at this many books a second (no sudden change; at once with reduced motion). */
export const PAGE_RANGE_EASE = 20;

/**
 * How strongly a page face shows its lines (0–1), over the flat paper-and-outline face: full up to
 * `range` books from the camera, fading to none over PAGE_FADE_BOOKS past it, and fading in from
 * LOD_MIN_PX over PAGE_THIN_FADE_PX of face thickness, so no book's lines pop on or off.
 */
export function pageLineAlpha(booksFromCamera: number, thicknessPx: number, range: number): number {
  const away = Math.abs(booksFromCamera) - Math.max(0, range);
  const near = away <= 0 ? 1 : Math.max(0, 1 - away / PAGE_FADE_BOOKS);
  const thick = Math.min(1, Math.max(0, (thicknessPx - LOD_MIN_PX) / PAGE_THIN_FADE_PX));
  const alpha = near * thick;
  return Number.isFinite(alpha) ? alpha : 0;
}

/** The page lines' range after `dtMs`, moving towards `target` at PAGE_RANGE_EASE books a second (at once with reduced motion, or the first time). */
export function easePageRange(current: number, target: number, dtMs: number, reduced: boolean): number {
  if (reduced || !Number.isFinite(current)) return target;
  const step = (PAGE_RANGE_EASE * Math.max(0, Math.min(dtMs, 100))) / 1000;
  return current > target ? Math.max(target, current - step) : Math.min(target, current + step);
}

/** How thin a face is on screen (px): its area over its longest edge. */
export function faceThickness(face: Pick<ProjectedFace, 'u' | 'v'>): number {
  const area = Math.abs(face.u.x * face.v.y - face.u.y * face.v.x);
  const longest = Math.max(Math.hypot(face.u.x, face.u.y), Math.hypot(face.v.x, face.v.y));
  return longest > 0 ? area / longest : 0;
}


// ---- Overlays ----

/** The top-down inset redraws at most every this many frames. */
export const INSET_EVERY = 2;

export interface InsetState {
  centre: number;
  /** The camera's turn when it was last drawn (degrees). */
  angle: number;
  frame: number;
}

/**
 * Whether the inset is due: its centre book changed or the camera turned at least a degree since
 * it was last drawn, and at least INSET_EVERY frames have passed. `last` null = never drawn.
 */
export function insetDue(last: InsetState | null, next: InsetState, every: number = INSET_EVERY): boolean {
  if (last === null) return true;
  if (next.frame - last.frame < every) return false;
  return next.centre !== last.centre || Math.abs(Math.round(next.angle) - Math.round(last.angle)) >= 1;
}

/** Whether the tag needs new text: a different centre book or a different whole-degree turn. */
export function tagChanged(last: { step: number; degrees: number } | null, step: number, degrees: number): boolean {
  return last === null || last.step !== step || last.degrees !== degrees;
}

// ---- Resolution ----

/** The canvas scales the stack steps down through, sharpest first. */
export const SCALE_STEPS = [2, 1.5, 1.25, 1] as const;
/** Step down when frames average longer than this (ms)… */
export const SLOW_FRAME_MS = 22;
/** …over at least this many frames (about a second of motion). */
export const MIN_FRAMES_TO_DECIDE = 30;
/** How much motion to average over before deciding (ms). */
export const DECIDE_AFTER_MS = 1000;

/**
 * Whether the motion so far is enough to decide on: at least DECIDE_AFTER_MS of it over at least
 * MIN_FRAMES_TO_DECIDE frames. A device drawing under 30 frames a second takes longer than a
 * second to get there, and until then keeps counting (so a slow device does get a verdict).
 */
export function budgetDue(motionMs: number, frames: number): boolean {
  return motionMs >= DECIDE_AFTER_MS && frames >= MIN_FRAMES_TO_DECIDE;
}

/** The scale to draw at next: one step down if frames are slow, never up, never below 1. */
export function nextScale(current: number, averageFrameMs: number, frames: number = MIN_FRAMES_TO_DECIDE): number {
  if (!(current > 1)) return Math.max(1, current || 1);
  if (frames < MIN_FRAMES_TO_DECIDE || !(averageFrameMs > SLOW_FRAME_MS)) return current;
  for (const step of SCALE_STEPS) if (step < current - 1e-9) return step;
  return 1;
}

// ---- Decor, then resolution: the per-visit budget ----

/** How much decor (clouds) the pile shows: all of it, about half, or none (the sky and ground stay). */
export type Decor = 'none' | 'reduced' | 'full';
/** Least first. */
export const DECOR_LEVELS = ['none', 'reduced', 'full'] as const satisfies readonly Decor[];

export function decorRank(decor: Decor): number {
  return DECOR_LEVELS.indexOf(decor);
}

/** The lesser of two decor levels. */
export function minDecor(a: Decor, b: Decor): Decor {
  return decorRank(a) <= decorRank(b) ? a : b;
}

/** One level less decor (none stays none). */
export function lowerDecor(decor: Decor): Decor {
  return DECOR_LEVELS[Math.max(0, decorRank(decor) - 1)];
}

/** What the drawing may spend this visit: the decor and the canvas scale (both only ever go down). */
export interface Budget {
  decor: Decor;
  scale: number;
  /** How far the page lines reach (left out: not part of this budget). */
  pages?: PageLines;
}

/**
 * The budget for the rest of the visit after a second of motion: unchanged unless the frames were
 * slow (as nextScale decides); slow, decor goes down a level first (full → reduced → none), then
 * the page lines are cut back to the books near the eye line (all → near), and only then does the
 * resolution step down. One step per decision, never back up (so nothing flips on and off).
 * `current.decor` is the decor in effect (none when there's none to lose: clouds off, or the
 * reader's own choice).
 */
export function nextBudget(current: Budget, averageFrameMs: number, frames: number = MIN_FRAMES_TO_DECIDE): Budget {
  if (frames < MIN_FRAMES_TO_DECIDE || !(averageFrameMs > SLOW_FRAME_MS)) return current;
  if (current.decor !== 'none') return { ...current, decor: lowerDecor(current.decor) };
  if (current.pages === 'all') return { ...current, pages: 'near' };
  return { ...current, scale: nextScale(current.scale, averageFrameMs, frames) };
}

/**
 * Whether the frames are still slow with every step above already taken: this device can't keep up
 * with the pile as it is (pileShapeSetting.ts: flat from its next opening).
 */
export function budgetSpent(current: Budget, averageFrameMs: number, frames: number = MIN_FRAMES_TO_DECIDE): boolean {
  if (frames < MIN_FRAMES_TO_DECIDE || !(averageFrameMs > SLOW_FRAME_MS)) return false;
  const next = nextBudget(current, averageFrameMs, frames);
  return next.decor === current.decor && next.pages === current.pages && next.scale === current.scale;
}

/** Why the decor in effect is what it is: the device's setting, slow frames this visit, reduced motion, or the benchmark. */
export type DecorWhy = 'setting' | 'slow' | 'motion' | 'fixed';

/** Reduced motion shows at most this much decor. */
export const REDUCED_MOTION_DECOR: Decor = 'reduced';

/**
 * The decor drawn: the least of the device's setting, this visit's cap (slow frames) and, with
 * reduced motion, REDUCED_MOTION_DECOR; and why (the setting first when they tie).
 */
export function decorInEffect(setting: Decor, cap: Decor, reducedMotion: boolean): { decor: Decor; why: DecorWhy } {
  const motion: Decor = reducedMotion ? REDUCED_MOTION_DECOR : 'full';
  const decor = minDecor(setting, minDecor(cap, motion));
  if (decor === setting) return { decor, why: 'setting' };
  if (decor === motion && decorRank(cap) >= decorRank(motion)) return { decor, why: 'motion' };
  return { decor, why: 'slow' };
}

/** Developer tools' "Pretend slow frames": each moving frame counts as at least this long (ms) for the budget. */
export const PRETEND_SLOW_FRAME_MS = 40;

/** The frame time the budget hears: the real one, or with "Pretend slow frames" at least PRETEND_SLOW_FRAME_MS. */
export function budgetFrameMs(dt: number, pretendSlow: boolean): number {
  return pretendSlow ? Math.max(dt, PRETEND_SLOW_FRAME_MS) : dt;
}

// ---- Benchmark overrides (developer tools) ----

/**
 * Everything the benchmark fixes while it runs. null = none: the stack follows its props and
 * steps its resolution down by itself, as in normal use.
 */
export interface StackOverrides {
  /** The canvas scale to draw at. */
  scale: number;
  /** Adaptive resolution (always off while benchmarking). */
  adaptive: false;
  /** Show and update the tag and the inset. */
  overlays: boolean;
  /** A coloured circle with an initial instead of the avatar emoji, to see what the emoji cost. */
  plainAvatars: boolean;
  settle: boolean;
  twist: number;
  /** How many spine labels the cache keeps while benchmarking (enough for every book a run shows). */
  labelCache: number;
  /** The decor drawn (clouds), whatever the setting, reduced motion or slow frames. */
  decor: Decor;
}
