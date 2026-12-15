/**
 * The angled shelf's and the pulled-out 3D book's tokens, read from the page (SpineShelf.tsx;
 * theme.css: --spine-shelf-*, --spine-book-*, the durations).
 */
import { cachedCoverLook } from '../../staircase/coverCache';
import { cssLength } from '../../staircase/canvasHelpers';
import type { BookLook } from './book3d';
import { DEFAULT_ASPECT } from './shelfLayout';
import type { VaryTokens } from './spineVary';

/** The tokens, read when a book comes out. */
export interface BookTokens extends BookLook {
  /** The shelf's turn (degrees, as CSS rotateY). */
  angle: number;
  /** The camera's distance (px). Its height is the row's perspective-origin (SpineShelf reads it there). */
  perspective: number;
  /** How much of the first stage the second overlaps (a share: the tip starts while the slide ends; the slide back while the tip back ends). */
  overlap: number;
  /** In the flight to the focus view, the share of it before the book turns (it moves first). */
  turnLag: number;
  /** The two stages, and the flight into the focus view (ms). */
  slideMs: number;
  tipMs: number;
  expandMs: number;
  /** The last of the way back (onto the flat spine) and the focus view's details fading in and out (ms). */
  fadeMs: number;
  /** The cover window: how many books each side, and each neighbour's share of the slide and its tip (degrees), nearest first. */
  window: number;
  windowPull: readonly number[];
  windowTilt: readonly number[];
  /** The window's books set off this far apart, nearest first (ms). */
  staggerMs: number;
}

/** A list token of plain numbers (--spine-window-pull: 0.45 0.2 0.1), or the fallback. */
const numbers = (value: string, fallback: readonly number[]) => {
  const list = value
    .trim()
    .split(/[\s,]+/)
    .map((x) => parseFloat(x))
    .filter((x) => Number.isFinite(x));
  return list.length > 0 ? list : fallback;
};

const ms = (value: string, fallback: number) => {
  const v = parseFloat(value);
  if (!Number.isFinite(v)) return fallback;
  return value.trim().endsWith('ms') ? v : v * 1000;
};

/** The tokens as `el` (the shelf: its angle may be the developer bar's) has them now; a phone on its side has its own. */
export function readBookTokens(el: Element = document.documentElement): BookTokens {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const num = (name: string, fallback: number) => {
    const x = parseFloat(v(name));
    return Number.isFinite(x) ? x : fallback;
  };
  return {
    angle: num('--spine-shelf-angle', -40),
    perspective: cssLength(v('--spine-shelf-perspective'), rem) || 1600,
    pull: num('--spine-book-pull', 1),
    tilt: num('--spine-book-tilt', 30),
    overlap: num('--spine-book-overlap', 0.35),
    turnLag: num('--spine-book-turn-lag', 0.25),
    slideMs: ms(v('--duration-spine-slide'), 380),
    tipMs: ms(v('--duration-spine-tip'), 320),
    expandMs: ms(v('--duration-spine-expand'), 480),
    fadeMs: ms(v('--duration-crossfade'), 160),
    window: num('--spine-window', 2),
    windowPull: numbers(v('--spine-window-pull'), [0.45, 0.2, 0.1]),
    windowTilt: numbers(v('--spine-window-tilt'), [14, 7, 3.5]),
    staggerMs: ms(v('--duration-spine-window-stagger'), 40),
  };
}

/** The variation's amounts (theme.css: --spine-vary-*). */
export function readVaryTokens(el: Element = document.documentElement): VaryTokens {
  const css = getComputedStyle(el);
  const num = (name: string, fallback: number) => {
    const x = parseFloat(css.getPropertyValue(name));
    return Number.isFinite(x) ? x : fallback;
  };
  return {
    backLeast: num('--spine-vary-back-least', 0.01),
    backMost: num('--spine-vary-back-most', 0.05),
    flush: num('--spine-vary-flush', 0.35),
    gapShare: num('--spine-vary-gap-share', 0.16),
    leanShare: num('--spine-vary-lean-share', 0.6),
    leanLeast: num('--spine-vary-lean-least', 1),
    leanMost: num('--spine-vary-lean-most', 3),
  };
}

/** A length token (px) as `el` has it: the shelf's end margin. */
export function readLength(el: Element, name: string, fallback: number): number {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return cssLength(getComputedStyle(el).getPropertyValue(name).trim(), rem) || fallback;
}

/** The cover shape this device knows for a book (the Bookstack's cache), else the usual one. */
export function knownAspect(coverUrl: string | null): number {
  const a = coverUrl ? cachedCoverLook(coverUrl).aspect : null;
  return a && a > 0 && Number.isFinite(a) ? a : DEFAULT_ASPECT;
}

/** --duration-spine-settle (ms): the flat rise easing in without the falloff. */
export function readSettleMs(): number {
  return ms(getComputedStyle(document.documentElement).getPropertyValue('--duration-spine-settle'), 0);
}
