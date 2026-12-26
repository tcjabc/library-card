import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { finalePictures, noTree, PICTURE_CACHE, pictureNames, pictureScale, pictureTotals, urlOf } from '../../screens/journeys/paper/pictures';
import { SLOW_FRAME_MS } from '../../staircase/drawBudget';
import { FINALE_PARTY_AT_MS } from '../finale';
import list from '../../screens/journeys/paper/redwood/pictures.json';
import {
  backdropAt,
  countFrame,
  crownTop,
  FACTORS,
  FINALE_FIRST_HOP_MS,
  FINALE_HOP_EVERY_MS,
  FINALE_HOP_MS,
  finaleCamera,
  finaleStart,
  FOREST_REPEAT,
  groundShows,
  groundY,
  hopPath,
  LENGTHS,
  lowerTier,
  lowestStepIn,
  NO_FRAMES,
  PAPER_SLOW_FRAME_MS,
  passerPlace,
  passers,
  perchY,
  repeatOffset,
  restingPlace,
  scrollForStep,
  STEP,
  tierNow,
  visitTier,
  worldHeight,
  zoomScale,
} from '../paperScene';

// The paper Redwood (docs/journeys.md, "Paper art"), at every length a journey can have.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const folder = new URL('../../screens/journeys/paper/redwood/', import.meta.url);

describe('the tree', () => {
  it('is one locked segment per book, on alternating sides', () => {
    for (const steps of LENGTHS) {
      expect(worldHeight(steps) - worldHeight(steps - 1)).toBe(STEP);
      for (let i = 1; i < steps; i++) {
        expect(perchY(i, steps) - perchY(i + 1, steps)).toBe(STEP);
        expect(restingPlace(i, steps).side).toBe(-restingPlace(i + 1, steps).side);
      }
      expect(crownTop(steps)).toBeCloseTo(90);
      expect(restingPlace(0, steps).y).toBeGreaterThan(groundY(steps));
      expect(restingPlace(0, steps).y).toBeLessThan(worldHeight(steps));
    }
  });

  it('keeps the traveller in view at every step and size', () => {
    for (const steps of LENGTHS)
      for (const height of [390, 620, 844, 1100])
        for (let step = 0; step <= steps; step++) {
          const y = restingPlace(step, steps).y - scrollForStep(step, steps, height);
          expect(y).toBeGreaterThan(160);
          expect(y).toBeLessThanOrEqual(height);
        }
  });

  it('fits the whole tree under the bar when zoomed out', () => {
    for (const steps of LENGTHS) for (const height of [390, 844]) expect((worldHeight(steps) - 90) * zoomScale(steps, height, 56)).toBeLessThanOrEqual(height - 56 + 0.01);
  });
});

describe('a hop', () => {
  it('starts where it was, ends where it lands, and goes over the line between', () => {
    const from = restingPlace(3, 15);
    const to = restingPlace(4, 15);
    const path = hopPath(from, to);
    expect(path[0]).toEqual({ x: from.x - to.x, y: from.y - to.y });
    expect(path.at(-1)).toEqual({ x: 0, y: 0 });
    path.slice(1, -1).forEach((p, i) => expect(p.y).toBeLessThan((from.y - to.y) * (1 - (i + 1) / (path.length - 1))));
  });
});

describe('depth', () => {
  it('moves far things slower than the tree and near ones faster', () => {
    expect(FACTORS.sky).toBeLessThan(FACTORS.far);
    expect(FACTORS.far).toBeLessThan(FACTORS.near);
    expect(FACTORS.near).toBeLessThan(1);
    expect(FACTORS.butterfly).toBeGreaterThan(1);
    expect(FACTORS.close).toBeGreaterThan(FACTORS.butterfly);
  });

  it('never moves the forest more than one repeat', () => {
    for (let climbed = -50; climbed < 6000; climbed += 37) {
      const offset = repeatOffset(climbed, FACTORS.far);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThan(FOREST_REPEAT);
    }
  });

  it('shows only a few passers at once, and hides the rest', () => {
    for (const steps of LENGTHS) {
      const all = passers(steps);
      expect(all.length).toBeLessThanOrEqual(15);
      for (let top = 0; top <= worldHeight(steps) - 844; top += 50) expect(all.filter((p) => passerPlace(p, top, 390, 844)).length).toBeLessThanOrEqual(6);
    }
  });

  it('keeps close leaves at the edges', () => {
    for (const p of passers(30).filter((q) => q.factor === FACTORS.close)) {
      const x = passerPlace(p, p.at, 390, 844)!.x;
      expect(Math.min(x, 390 - x)).toBeLessThanOrEqual(20);
    }
  });
});

describe('motion levels', () => {
  it('go down one at a time and stop at Still', () => {
    expect(lowerTier('full')).toBe('no-close');
    expect(lowerTier('no-close')).toBe('no-ambient');
    expect(lowerTier('no-ambient')).toBe('still');
    expect(lowerTier('still')).toBe('still');
  });

  it('follow the switch, unless the device asks for reduced motion', () => {
    expect(tierNow('auto', 'no-close', false)).toBe('no-close');
    expect(tierNow('full', 'still', false)).toBe('full');
    expect(tierNow('full', 'full', true)).toBe('still');
  });

  it('judge about a second of frames', () => {
    const run = (dt: number, pretend = false) => {
      let count = NO_FRAMES;
      for (let i = 0; i < 200; i++) {
        const next = countFrame(count, dt, pretend);
        if (next.average !== undefined) return next;
        count = next.count;
      }
      return null;
    };
    expect(run(16.7)?.slow).toBe(false);
    expect(run(40)?.slow).toBe(true);
    expect(run(40)?.count).toEqual(NO_FRAMES);
    // The paper scenes' own limit: the G Pad's 25.1 ms at Full stays there.
    expect(PAPER_SLOW_FRAME_MS).toBe(30);
    expect(run(25.1)?.slow).toBe(false);
    expect(run(31)?.slow).toBe(true);
    // The pile's, the shelf's and the drawn scenes' limit hasn't moved.
    expect(SLOW_FRAME_MS).toBe(22);
    // "Pretend slow frames": a quick frame counts as slow, and its real average is still shown.
    expect(run(16.7, true)?.slow).toBe(true);
    expect(run(16.7, true)?.average).toBeCloseTo(16.7);
  });

  it('are at most what the Sky decoration setting allows, then what this visit does', () => {
    expect(visitTier('full', 'full', false)).toEqual({ tier: 'full', why: 'setting' });
    expect(visitTier('reduced', 'full', false)).toEqual({ tier: 'no-ambient', why: 'setting' });
    expect(visitTier('none', 'full', false)).toEqual({ tier: 'still', why: 'setting' });
    expect(visitTier('full', 'no-close', false)).toEqual({ tier: 'no-close', why: 'slow' });
    expect(visitTier('reduced', 'no-close', false)).toEqual({ tier: 'no-ambient', why: 'setting' });
    expect(visitTier('reduced', 'still', false)).toEqual({ tier: 'still', why: 'slow' });
    expect(visitTier('full', 'full', true)).toEqual({ tier: 'still', why: 'motion' });
  });
});

describe('the finale', () => {
  const heights = [390, 620, 844, 1280];

  it('hops the last steps to the top, landing before the card', () => {
    for (let steps = 3; steps <= 30; steps++) {
      const hops = steps - finaleStart(steps);
      expect(hops).toBe(3);
      expect(FINALE_FIRST_HOP_MS + (hops - 1) * FINALE_HOP_EVERY_MS + FINALE_HOP_MS).toBeLessThan(FINALE_PARTY_AT_MS);
    }
  });

  it('shows the squirrel from its first hop to its last, and never past the tree’s foot', () => {
    for (let steps = 3; steps <= 30; steps++)
      for (const height of heights) {
        const { from, to } = finaleCamera(steps, height);
        expect(from).toBeGreaterThanOrEqual(to);
        expect(from + height).toBeLessThanOrEqual(worldHeight(steps));
        expect(restingPlace(steps, steps).y - to).toBeLessThanOrEqual(height);
        expect(restingPlace(steps, steps).y - to).toBeGreaterThan(160);
        expect(restingPlace(finaleStart(steps), steps).y - from).toBeLessThanOrEqual(height);
      }
  });

  it('loads only the pictures its view shows', () => {
    for (let steps = 3; steps <= 30; steps++)
      for (const height of heights) {
        const { from } = finaleCamera(steps, height);
        const wanted = finalePictures(steps, height);
        for (const name of ['trunk', 'crown', 'squirrel', 'step-read'] as const) expect(wanted).toContain(name);
        for (const name of ['wide-forest', 'step-unread', 'close-left'] as const) expect(wanted).not.toContain(name);
        expect(wanted.includes('roots')).toBe(groundShows(steps, from + height));
        const lowest = lowestStepIn(steps, from + height);
        if (lowest > 1) expect(perchY(lowest - 1, steps) - 130).toBeGreaterThanOrEqual(from + height);
      }
    expect(pictureTotals(finalePictures(15, 844), '2').bytes).toBeLessThan(400 * 1024);
  });
});

describe('the backdrop', () => {
  it('is at rest at the foot of the tree, and stays there when the whole tree fits', () => {
    expect(backdropAt(worldHeight(30) - 844, 30, 844)).toEqual({ sky: 0, far: 0, near: 0, ground: 0 });
    expect(backdropAt(0, 3, 1280).sky).toBe(0);
  });
});

describe('loading the pictures', () => {
  it('takes 2x on the tablets and phones, 1.5x below', () => {
    expect([1, 1.5, 1.6].map(pictureScale)).toEqual(['1.5', '1.5', '1.5']);
    expect([2, 3].map(pictureScale)).toEqual(['2', '2']);
  });

  it('has an address for every one, and leaves the zoomed-out forest to the developer page', () => {
    for (const name of pictureNames(true)) for (const scale of ['1.5', '2'] as const) expect(urlOf(name, scale), name).toBeTruthy();
    expect(pictureNames(false)).not.toContain('wide-forest');
  });

  it('gives up on the tree only once all have settled without its trunk or crown', () => {
    expect(noTree({ settled: false, loaded: new Set() })).toBe(false);
    expect(noTree({ settled: true, loaded: new Set(['trunk']) })).toBe(true);
    expect(noTree({ settled: true, loaded: new Set(['trunk', 'crown']) })).toBe(false);
  });

  it('keeps them in one cache with a cap, outside the precache', () => {
    const config = read('../../../vite.config.ts');
    expect(config).toContain(`cacheName: '${PICTURE_CACHE}'`);
    expect(config.match(/globPatterns: .*/)?.[0]).not.toContain('webp');
    const cap = Number(config.match(/journey-pictures'[\s\S]*?maxEntries: (\d+)/)?.[1]);
    expect(cap).toBeGreaterThanOrEqual(pictureNames(true).length * 2);
    expect(cap).toBeLessThanOrEqual(100);
  });
});

describe('the baked pictures', () => {
  const files = Object.values(list).flatMap((p) => Object.values(p.files));

  it('are all there, as listed, with nothing left over', () => {
    for (const f of files) {
      expect(existsSync(new URL(f.file, folder)), f.file).toBe(true);
      expect(statSync(new URL(f.file, folder)).size, f.file).toBe(f.bytes);
    }
    expect(readdirSync(folder).filter((f) => f.endsWith('.webp')).sort()).toEqual([...new Set(files.map((f) => f.file))].sort());
  });

  it('stay within the journey’s budget', () => {
    for (const scale of ['1.5', '2'] as const) {
      const used = Object.values(list).map((p) => p.files[scale]);
      expect(used.reduce((n, f) => n + f.bytes, 0)).toBeLessThan(700 * 1024);
      expect(used.reduce((n, f) => n + f.pixels * 4, 0)).toBeLessThan(26 * 1048576);
    }
  });

  it('are drawn to the same step as the page', () => {
    expect(read('../../../scripts/bake-journeys/redwood.mjs')).toContain(`export const STEP = ${STEP};`);
  });
});

describe('the styles', () => {
  const css = read('../../screens/journeys/paper/paper.css') + read('../../screens/journeys/paper/paperJourney.css') + read('../../screens/journeys/paper/paperMoves.css');

  it('use tokens that exist, and no colour of their own', () => {
    const theme = read('../../theme.css');
    const own = ['--paper-scale', '--paper-centre', '--paper-track-width'];
    for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) if (!own.includes(token)) expect(theme, token).toContain(`${token}:`);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it('never blur, filter or blend, and draw no gradient (it crashed the Chrome 103 emulator)', () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/filter\s*:|blur\(|mix-blend-mode|background-blend-mode|gradient\(/);
  });
});
