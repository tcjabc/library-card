import { describe, expect, it } from 'vitest';
import { THICKEST, THICKNESS, THINNEST } from '../../../staircase/bookShapes';
import {
  falloffWeight,
  FALLOFF_RANGE,
  fractionalIndex,
  keptIndex,
  LAYER_REACH,
  layerWindow,
  lifts,
  nearestIndex,
  neighboursNearestFirst,
  scrollLeftFor,
  slipcaseWidthScale,
  SPINE_HEIGHT_RANGE,
  SPINE_ROOM_QUERY,
  spineHeightScale,
  spineWidthScale,
  stepIndex,
} from '../spineLayout';
import { PHONE_LANDSCAPE_BAND } from '../../../ui/layoutBands';

// The spine shelf prototype's arithmetic (spineLayout.ts, SpineRow.tsx).

const centres = [20, 60, 110, 150, 200];

describe('which spine is in the middle', () => {
  it('finds the nearest centre by binary search, ties to the left', () => {
    expect(nearestIndex([], 50)).toBe(-1);
    expect(nearestIndex(centres, -100)).toBe(0);
    expect(nearestIndex(centres, 20)).toBe(0);
    expect(nearestIndex(centres, 39)).toBe(0);
    expect(nearestIndex(centres, 40)).toBe(0);
    expect(nearestIndex(centres, 41)).toBe(1);
    expect(nearestIndex(centres, 130)).toBe(2);
    expect(nearestIndex(centres, 176)).toBe(4);
    expect(nearestIndex(centres, 9999)).toBe(4);
  });

  it('agrees with a plain search over many uneven spines', () => {
    const many: number[] = [];
    let x = 0;
    for (let i = 0; i < 500; i++) {
      x += 30 + ((i * 7919) % 23);
      many.push(x);
    }
    for (let probe = 0; probe < x + 50; probe += 7) {
      let best = 0;
      for (let i = 1; i < many.length; i++) if (Math.abs(many[i] - probe) < Math.abs(many[best] - probe)) best = i;
      expect(Math.abs(many[nearestIndex(many, probe)] - probe)).toBe(Math.abs(many[best] - probe));
    }
  });

  it('says how far along the row the middle is, in spines', () => {
    expect(fractionalIndex(centres, 60)).toBe(1);
    expect(fractionalIndex(centres, 85)).toBeCloseTo(1.5);
    expect(fractionalIndex(centres, 50)).toBeCloseTo(0.75);
    expect(fractionalIndex(centres, 0)).toBe(0);
    expect(fractionalIndex(centres, 500)).toBe(4);
    expect(fractionalIndex([], 10)).toBe(0);
  });
});

describe('the raise falls off over three spines each side', () => {
  it('is whole in the middle, less each spine out, none past the range', () => {
    expect(falloffWeight(0)).toBe(1);
    expect(falloffWeight(1)).toBeLessThan(falloffWeight(0.5));
    expect(falloffWeight(-1)).toBe(falloffWeight(1));
    expect(falloffWeight(FALLOFF_RANGE)).toBeGreaterThan(0);
    expect(falloffWeight(FALLOFF_RANGE + 0.5)).toBe(0);
    expect(falloffWeight(10)).toBe(0);
  });

  it('touches at most the middle spine and three each side, within the row', () => {
    const at = lifts(10, 100);
    expect(at.map((l) => l.index)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(at.find((l) => l.index === 10)?.weight).toBe(1);
    // Between two spines the eight nearest share it, none with all of it.
    const between = lifts(10.5, 100);
    expect(between.every((l) => l.weight < 1 && l.index >= 7 && l.index <= 14)).toBe(true);
    expect(lifts(0, 3).map((l) => l.index)).toEqual([0, 1, 2]);
    expect(lifts(0, 0)).toEqual([]);
  });
});

describe('moving the row', () => {
  it('puts a spine in the middle, within the row’s scroll range', () => {
    expect(scrollLeftFor(500, 400, 10000)).toBe(300);
    expect(scrollLeftFor(100, 400, 10000)).toBe(0);
    expect(scrollLeftFor(9900, 400, 9000)).toBe(9000);
  });

  it('steps one book with the arrow keys, to the ends with Home and End', () => {
    expect(stepIndex(3, 'ArrowRight', 10)).toBe(4);
    expect(stepIndex(3, 'ArrowLeft', 10)).toBe(2);
    expect(stepIndex(9, 'ArrowRight', 10)).toBe(9);
    expect(stepIndex(0, 'ArrowLeft', 10)).toBe(0);
    expect(stepIndex(5, 'Home', 10)).toBe(0);
    expect(stepIndex(5, 'End', 10)).toBe(9);
    expect(stepIndex(5, 'Enter', 10)).toBeNull();
    expect(stepIndex(0, 'ArrowRight', 0)).toBeNull();
  });

  it('keeps a window of books round the middle as layers, within the row', () => {
    expect(layerWindow(100, 500)).toEqual([100 - LAYER_REACH, 100 + LAYER_REACH]);
    expect(layerWindow(2, 500)).toEqual([0, 2 + LAYER_REACH]);
    expect(layerWindow(499.4, 500)).toEqual([499 - LAYER_REACH, 499]);
    expect(layerWindow(3, 5)).toEqual([0, 4]);
    expect(layerWindow(0, 0)).toEqual([0, -1]);
  });

  it('fetches the neighbours’ covers nearest first, right before left', () => {
    expect(neighboursNearestFirst(5, 100, 3)).toEqual([6, 4, 7, 3, 8, 2]);
    expect(neighboursNearestFirst(0, 3, 3)).toEqual([1, 2]);
  });

  it('keeps the same book after a change, else the one now in its place', () => {
    expect(keptIndex(['a', 'b', 'c'], 'c', 0)).toBe(2);
    expect(keptIndex(['a', 'c'], 'b', 1)).toBe(1);
    expect(keptIndex(['a'], 'b', 4)).toBe(0);
    expect(keptIndex([], 'a', 0)).toBe(-1);
  });
});

describe('spine sizes', () => {
  it('a spine is as thick as the book in the Bookstack’s pile', () => {
    for (const isbn of ['9780000100000', '9780000100001', '9784000000002', 'no-isbn:abc']) {
      const w = spineWidthScale(isbn);
      expect(w).toBeGreaterThanOrEqual(THINNEST / THICKNESS - 1e-9);
      expect(w).toBeLessThanOrEqual(THICKEST / THICKNESS + 1e-9);
      expect(spineWidthScale(isbn)).toBe(w);
    }
  });

  it('a set’s slipcase is two to four books thick', () => {
    expect(slipcaseWidthScale(1)).toBe(2);
    expect(slipcaseWidthScale(3)).toBe(3);
    expect(slipcaseWidthScale(12)).toBe(4);
    expect(slipcaseWidthScale(0)).toBe(2);
  });

  it('heights vary a little, the same for a book every time', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 50; i++) {
      const h = spineHeightScale(`book-${i}`);
      expect(h).toBeGreaterThanOrEqual(SPINE_HEIGHT_RANGE[0]);
      expect(h).toBeLessThanOrEqual(SPINE_HEIGHT_RANGE[1]);
      seen.add(Math.round(h * 100));
    }
    expect(seen.size).toBeGreaterThan(5);
    expect(spineHeightScale('x')).toBe(spineHeightScale('x'));
  });
});

describe('SPINE_ROOM_QUERY', () => {
  /** The query's min-width / min-height in px (1rem = 16px): it's written in the min/max form only. */
  function minimums(query: string) {
    const m = query.match(/^\(min-width: (\d+)rem\) and \(min-height: (\d+)rem\)$/);
    expect(m).not.toBeNull();
    return { width: Number(m![1]) * 16, height: Number(m![2]) * 16 };
  }
  const room = (w: number, h: number) => {
    const min = minimums(SPINE_ROOM_QUERY);
    return w >= min.width && h >= min.height;
  };

  it('falls back to Covers only on a phone held upright', () => {
    for (const [w, h] of [[390, 760], [360, 740], [320, 640], [375, 667], [430, 932]]) expect(room(w, h), `${w}x${h}`).toBe(false);
  });

  it('shows spines on a phone on its side, Safari toolbar showing or not, and on tablets', () => {
    // 844x340 and 667x320: Safari's visible height on its side with the toolbar showing.
    for (const [w, h] of [[844, 390], [932, 430], [667, 375], [740, 360], [844, 340], [667, 320], [1280, 620], [960, 560], [800, 1100]]) {
      expect(room(w, h), `${w}x${h}`).toBe(true);
    }
  });

  it('the phone landscape layout covers every landscape phone it lets in', () => {
    const phoneMax = Number(PHONE_LANDSCAPE_BAND.match(/max-height: (\d+)rem/)![1]) * 16;
    expect(minimums(SPINE_ROOM_QUERY).height).toBeLessThan(phoneMax);
    expect(430).toBeLessThanOrEqual(phoneMax);
  });
});
