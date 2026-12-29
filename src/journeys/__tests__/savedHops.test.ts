import { describe, expect, it } from 'vitest';
import { layoutOf } from '../paperScene';
import { anchorsOf, canFollow, hoppedStep, hopsWaiting, pathOf, scrollAtStep, stepAtScroll, type PageRange } from '../savedHops';
import { ARTS, HEIGHTS } from './paperArts';

describe('hops waiting', () => {
  it('are the confirmed reads this device hasn’t hopped yet', () => {
    expect(hopsWaiting(3, 5)).toBe(2);
    expect(hopsWaiting(0, 6)).toBe(6);
    expect(hopsWaiting(5, 5)).toBe(0);
  });

  it('nothing stored: the reader is where they are, with none waiting', () => {
    expect(hoppedStep(null, 7)).toBe(7);
    expect(hopsWaiting(null, 7)).toBe(0);
  });

  it('an undone read takes the hopped step down with it', () => {
    expect(hoppedStep(6, 5)).toBe(5);
    expect(hopsWaiting(6, 5)).toBe(0);
  });
});

describe.each(ARTS)('$name: the traveller and the page', ({ art }) => {
  const { scene } = art;
  /** The page's scroll at this length and height, with the title block (190 px) over an upright one's world. */
  const pages = (steps: number) =>
    HEIGHTS.map((height): PageRange => {
      const title = height > 700 ? 190 : 0;
      return { lo: -title, hi: Math.max(-title, layoutOf(scene, steps).height - height), middle: height / 2 };
    });
  const lengths = [3, 5, 8, 15, 30];

  it('reaches Start at one end of the page and the last step at the other', () => {
    for (const steps of lengths) {
      const anchors = anchorsOf(layoutOf(scene, steps));
      for (const range of pages(steps).filter((r) => canFollow(r, steps))) {
        const [start, end] = scene.direction === 'up' ? [range.hi, range.lo] : [range.lo, range.hi];
        expect(stepAtScroll(range, anchors, start)).toBeCloseTo(0, 5);
        expect(stepAtScroll(range, anchors, end)).toBeCloseTo(steps, 5);
      }
    }
  });

  it('only ever goes on as the page does, and a step’s own scroll position gives that step', () => {
    for (const steps of lengths) {
      const anchors = anchorsOf(layoutOf(scene, steps));
      for (const range of pages(steps).filter((r) => canFollow(r, steps))) {
        for (let step = 0; step <= steps; step++) {
          const scroll = scrollAtStep(range, anchors, step);
          expect(scroll).toBeGreaterThanOrEqual(range.lo);
          expect(scroll).toBeLessThanOrEqual(range.hi);
          // The browser may round the scroll to a whole px.
          expect(Math.round(stepAtScroll(range, anchors, Math.round(scroll)))).toBe(step);
        }
        let before = stepAtScroll(range, anchors, range.lo);
        const way = scene.direction === 'up' ? -1 : 1;
        for (let scroll = range.lo; scroll <= range.hi; scroll += 9) {
          const now = stepAtScroll(range, anchors, scroll);
          expect((now - before) * way).toBeGreaterThanOrEqual(-1e-9);
          before = now;
        }
      }
    }
  });

  it('a step the page can centre is centred', () => {
    const anchors = anchorsOf(layoutOf(scene, 30));
    for (const range of pages(30)) expect(scrollAtStep(range, anchors, 15) + range.middle).toBeCloseTo(anchors[15], 5);
  });

  it('is in view at every step', () => {
    for (const steps of lengths) {
      const layout = layoutOf(scene, steps);
      const anchors = anchorsOf(layout);
      for (const range of pages(steps)) {
        for (let step = 0; step <= steps; step++) {
          const y = layout.rest(step).y - scrollAtStep(range, anchors, step);
          expect(y).toBeGreaterThan(0);
          expect(y).toBeLessThan(range.middle * 2 + 30);
        }
      }
    }
  });

  it('goes along its own path, from one resting place to the next with no jump', () => {
    const layout = layoutOf(scene, 8);
    const at = pathOf(layout, scene.traveller);
    for (let step = 0; step <= 8; step++) expect(at(step)).toMatchObject(layout.rest(step));
    let before = at(0);
    for (let p = 0.01; p <= 8; p += 0.01) {
      const now = at(p);
      expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(14);
      before = now;
    }
  });
});

describe('a page that hardly scrolls', () => {
  it('isn’t followed, and still says where each step is', () => {
    const range: PageRange = { lo: 0, hi: 20, middle: 400 };
    const anchors = [900, 700, 500, 300];
    expect(canFollow(range, 3)).toBe(false);
    expect(canFollow({ ...range, hi: 200 }, 3)).toBe(true);
    for (let step = 0; step <= 3; step++) expect(scrollAtStep(range, anchors, step)).toBeGreaterThanOrEqual(0);
  });
});
