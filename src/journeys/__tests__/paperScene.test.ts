import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import list from '../../screens/journeys/paper/redwood/pictures.json';
import {
  countFrame,
  crownTop,
  FACTORS,
  FOREST_REPEAT,
  groundY,
  hopPath,
  LENGTHS,
  lowerTier,
  passerPlace,
  passers,
  perchY,
  repeatOffset,
  restingPlace,
  scrollForStep,
  STEP,
  tierNow,
  worldHeight,
  zoomScale,
} from '../paperScene';

// The paper Redwood proof (#/dev/redwood; docs/journeys.md, "Paper art").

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
    const run = (dt: number) => {
      let count = { frames: 0, ms: 0 };
      for (let i = 0; i < 200; i++) {
        const next = countFrame(count, dt);
        if (next.average !== undefined) return next;
        count = next.count;
      }
      return null;
    };
    expect(run(16.7)?.slow).toBe(false);
    expect(run(40)?.slow).toBe(true);
    expect(run(40)?.count).toEqual({ frames: 0, ms: 0 });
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
  const css = read('../../screens/journeys/paper/paper.css');

  it('use tokens that exist, and no colour of their own', () => {
    const theme = read('../../theme.css');
    const own = ['--paper-scale'];
    for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) if (!own.includes(token)) expect(theme, token).toContain(`${token}:`);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it('never blur, filter or blend, and draw no gradient (it crashed the Chrome 103 emulator)', () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/filter\s*:|blur\(|mix-blend-mode|background-blend-mode|gradient\(/);
  });
});
