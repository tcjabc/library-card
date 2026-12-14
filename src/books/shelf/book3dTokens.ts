/**
 * The pulled-out 3D book's tokens, read from the page (SpineBook3D.tsx, SpineShelf.tsx; theme.css:
 * --spine-book-*, the durations).
 */
import { cachedCoverLook } from '../../staircase/coverCache';
import { cssLength } from '../../staircase/canvasHelpers';
import type { BookLook } from './book3d';
import { DEFAULT_ASPECT } from './shelfLayout';

/** The pulled-out book's tokens (theme.css: --spine-book-*, its durations), read when a book comes out. */
export interface BookTokens extends BookLook {
  /** The camera's distance (px). */
  perspective: number;
  /** How far above the raised book the camera is (px). */
  eye: number;
  /** The pivot: a share of the spine's width from its left (1: the edge where spine meets cover). */
  pivot: number;
  /** Out of the row, and into the focus view (ms). */
  pullMs: number;
  expandMs: number;
  /** Back into the row, fading as it goes, and the focus view's details fading in and out (ms). */
  fadeMs: number;
}

const ms = (value: string, fallback: number) => {
  const v = parseFloat(value);
  if (!Number.isFinite(v)) return fallback;
  return value.trim().endsWith('ms') ? v : v * 1000;
};

/** The tokens as the page has them now (a phone on its side has its own). */
export function readBookTokens(): BookTokens {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const rem = parseFloat(css.fontSize) || 16;
  const num = (name: string, fallback: number) => {
    const x = parseFloat(v(name));
    return Number.isFinite(x) ? x : fallback;
  };
  return {
    turn: num('--spine-book-turn', 30),
    pull: num('--spine-book-pull', 0.5),
    tip: num('--spine-book-tip', 0),
    perspective: cssLength(v('--spine-book-perspective'), rem) || 900,
    eye: cssLength(v('--spine-book-eye'), rem) || 0,
    pivot: num('--spine-book-pivot', 1),
    pullMs: ms(v('--duration-spine-pull'), 420),
    expandMs: ms(v('--duration-spine-expand'), 480),
    fadeMs: ms(v('--duration-crossfade'), 160),
  };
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
