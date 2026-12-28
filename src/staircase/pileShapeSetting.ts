import { useState, useSyncExternalStore } from 'react';
import { TWIST_DEG } from './stackProjection';

/**
 * "Bookstack shape" (Grown-ups → Settings → Motion and decoration), for this device only: a spiral,
 * a flat pile, or automatic, which is the spiral unless this device was too slow for it
 * (localStorage `library-card:stack-pile-shape`, cleared by "Reset this device" with the app's other
 * `library-card:` keys; not synced, not in backups). Followed live, also from another tab. The
 * grown-ups' own Bookstack is always flat and doesn't use it. (The covers' shapes are shapeSetting.ts.)
 */

export const PILE_SHAPES = ['auto', 'spiral', 'flat'] as const;
export type PileShape = (typeof PILE_SHAPES)[number];

export const PILE_SHAPE_KEY = 'library-card:stack-pile-shape';
/** "yes" once the spiral was still slow with nothing left to give up (drawBudget.budgetSpent). */
export const NEEDS_FLAT_KEY = 'library-card:stack-needs-flat';
export const DEFAULT_PILE_SHAPE: PileShape = 'auto';

/** A stored value as a shape (anything else: the default). */
export function parsePileShape(value: string | null): PileShape {
  return (PILE_SHAPES as readonly string[]).includes(value ?? '') ? (value as PileShape) : DEFAULT_PILE_SHAPE;
}

/** Whether the pile is drawn flat: chosen, or automatic on a device that needs it. */
export function pileIsFlat(shape: PileShape, needsFlat: boolean): boolean {
  return shape === 'flat' || (shape === 'auto' && needsFlat);
}

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

export function readPileShape(): PileShape {
  try {
    return parsePileShape(window.localStorage.getItem(PILE_SHAPE_KEY));
  } catch {
    return DEFAULT_PILE_SHAPE;
  }
}

/** Whether this device was found too slow for the spiral. */
export function readNeedsFlat(): boolean {
  try {
    return window.localStorage.getItem(NEEDS_FLAT_KEY) === 'yes';
  } catch {
    return false;
  }
}

/** Choose a shape. Any choice, automatic again too, forgets that the device was too slow, so it gets a fresh try. */
export function writePileShape(shape: PileShape): void {
  try {
    window.localStorage.removeItem(NEEDS_FLAT_KEY);
    if (shape === DEFAULT_PILE_SHAPE) window.localStorage.removeItem(PILE_SHAPE_KEY);
    else window.localStorage.setItem(PILE_SHAPE_KEY, shape);
  } catch {
    // No storage: the default it is.
  }
  tell();
}

/** The spiral is too slow here: with automatic, the pile is flat from the next time it opens. The other choices are the grown-up's. */
export function rememberNeedsFlat(): void {
  if (readPileShape() !== 'auto') return;
  try {
    window.localStorage.setItem(NEEDS_FLAT_KEY, 'yes');
  } catch {
    // No storage: the pile stays a spiral, at its plainest.
  }
  tell();
}

/** Forget that this device was too slow (its slow frames were only pretend: slowSetting.ts). */
export function forgetNeedsFlat(): void {
  try {
    window.localStorage.removeItem(NEEDS_FLAT_KEY);
  } catch {
    // Nothing kept.
  }
  tell();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (event: StorageEvent) => {
    if (event.key === PILE_SHAPE_KEY || event.key === NEEDS_FLAT_KEY || event.key === null) fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

/** The chosen shape, re-rendering when it changes. */
export function usePileShape(): PileShape {
  return useSyncExternalStore(subscribe, readPileShape, () => DEFAULT_PILE_SHAPE);
}

/** Whether this device needs flat, re-rendering when it changes (Settings says so). */
export function useNeedsFlat(): boolean {
  return useSyncExternalStore(subscribe, readNeedsFlat, () => false);
}

/**
 * The open pile's twist per book. What the device needs is read once, as the screen opens, so a pile
 * found too slow while someone scrolls it keeps its shape until the next opening.
 */
export function usePileTwist(): number {
  const shape = usePileShape();
  const [needsFlat] = useState(readNeedsFlat);
  return pileIsFlat(shape, needsFlat) ? 0 : TWIST_DEG;
}
