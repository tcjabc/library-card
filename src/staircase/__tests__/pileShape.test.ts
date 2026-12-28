import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAppStorageKey } from '../../grownups/helpers';
import { SLOW_FRAME_MS, budgetSpent, nextBudget, type Budget } from '../drawBudget';
import {
  DEFAULT_PILE_SHAPE,
  NEEDS_FLAT_KEY,
  PILE_SHAPE_KEY,
  parsePileShape,
  pileIsFlat,
  readNeedsFlat,
  readPileShape,
  rememberNeedsFlat,
  usePileTwist,
  writePileShape,
} from '../pileShapeSetting';
import { TWIST_DEG } from '../stackProjection';
import { STACK_SLOW_KEY, writeStackSlow } from '../slowSetting';

// "Bookstack shape" (src/staircase/pileShapeSetting.ts): spiral, flat, or flat only where the spiral is too slow.

const SLOW = SLOW_FRAME_MS + 10;
const FAST = SLOW_FRAME_MS - 6;

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('the setting', () => {
  it('is automatic unless chosen otherwise, whatever is stored', () => {
    expect(DEFAULT_PILE_SHAPE).toBe('auto');
    expect(readPileShape()).toBe('auto');
    for (const bad of [null, '', 'FLAT', 'round', '0', '{}']) expect(parsePileShape(bad)).toBe('auto');
    store.set(PILE_SHAPE_KEY, 'wobbly');
    expect(readPileShape()).toBe('auto');
    store.set(NEEDS_FLAT_KEY, 'maybe');
    expect(readNeedsFlat()).toBe(false);
  });

  it('keeps Spiral and Flat, and leaves nothing stored for Automatic', () => {
    for (const shape of ['spiral', 'flat'] as const) {
      writePileShape(shape);
      expect(store.get(PILE_SHAPE_KEY)).toBe(shape);
      expect(readPileShape()).toBe(shape);
    }
    writePileShape('auto');
    expect(store.size).toBe(0);
  });

  it('works without storage', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('blocked');
      },
    });
    expect(readPileShape()).toBe('auto');
    expect(readNeedsFlat()).toBe(false);
    expect(() => writePileShape('flat')).not.toThrow();
    expect(() => rememberNeedsFlat()).not.toThrow();
  });

  it('uses keys "Reset this device" clears', () => {
    expect(isAppStorageKey(PILE_SHAPE_KEY)).toBe(true);
    expect(isAppStorageKey(NEEDS_FLAT_KEY)).toBe(true);
  });
});

describe('which shape is drawn', () => {
  it('automatic is the spiral until the device needs flat; Spiral and Flat never change', () => {
    expect(pileIsFlat('auto', false)).toBe(false);
    expect(pileIsFlat('auto', true)).toBe(true);
    expect(pileIsFlat('spiral', true)).toBe(false);
    expect(pileIsFlat('flat', false)).toBe(true);
  });

  it('only automatic remembers a slow device, and any choice forgets it', () => {
    writePileShape('spiral');
    rememberNeedsFlat();
    expect(readNeedsFlat()).toBe(false);
    for (const shape of ['auto', 'spiral', 'flat'] as const) {
      writePileShape('auto');
      rememberNeedsFlat();
      expect(readNeedsFlat()).toBe(true);
      writePileShape(shape);
      expect(readNeedsFlat()).toBe(false);
    }
  });

  it('an open pile found too slow keeps its shape; the next opening is flat', () => {
    const twists: number[] = [];
    // Found too slow on its first render, then rendered again, as a screen still open is.
    const Screen = () => {
      twists.push(usePileTwist());
      const [found, setFound] = useState(false);
      if (!found) {
        rememberNeedsFlat();
        setFound(true);
      }
      return null;
    };
    renderToStaticMarkup(createElement(Screen));
    expect(readNeedsFlat()).toBe(true);
    expect(twists).toEqual([TWIST_DEG, TWIST_DEG]);
    twists.length = 0;
    renderToStaticMarkup(createElement(Screen));
    expect(twists).toEqual([0, 0]);
  });

  it('turning "Pretend slow frames" off forgets it; leaving it off doesn’t', () => {
    rememberNeedsFlat();
    writeStackSlow(false);
    expect(readNeedsFlat()).toBe(true);
    writeStackSlow(true);
    expect(store.get(STACK_SLOW_KEY)).toBe('on');
    expect(readNeedsFlat()).toBe(true);
    writeStackSlow(false);
    expect(readNeedsFlat()).toBe(false);
  });
});

describe('budgetSpent: too slow only after the last step', () => {
  it('stays quiet through every step down, then speaks once nothing is left', () => {
    let budget: Budget = { decor: 'full', pages: 'all', scale: 2 };
    const seen: Budget[] = [];
    while (!budgetSpent(budget, SLOW)) {
      seen.push(budget);
      budget = nextBudget(budget, SLOW);
      expect(seen.length).toBeLessThan(20);
    }
    expect(seen).toHaveLength(6);
    expect(budget).toEqual({ decor: 'none', pages: 'near', scale: 1 });
  });

  it('never on good frames or too few of them', () => {
    const last: Budget = { decor: 'none', pages: 'near', scale: 1 };
    expect(budgetSpent(last, FAST)).toBe(false);
    expect(budgetSpent(last, SLOW_FRAME_MS)).toBe(false);
    expect(budgetSpent(last, SLOW, 5)).toBe(false);
    expect(budgetSpent(last, Number.NaN)).toBe(false);
  });
});
