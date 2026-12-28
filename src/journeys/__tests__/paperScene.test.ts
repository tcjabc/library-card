import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOADED_THEMES } from '../../screens/journeys/paper/loadPaper';
import { noTrack, PICTURE_CACHE, pictureNames, pictureOf, pictureScale, STAR_PICTURES, urlOf } from '../../screens/journeys/paper/pictures';
import { SLOW_FRAME_MS } from '../../staircase/drawBudget';
import { JOURNEYS } from '../journeys';
import {
  climbedAt,
  CLOSE,
  countFrame,
  gapFor,
  glidePath,
  hopPath,
  isClose,
  layerAt,
  layoutOf,
  LENGTHS,
  lowerTier,
  NO_FRAMES,
  PAPER_SLOW_FRAME_MS,
  passerPlace,
  repeatOffset,
  scrollForStep,
  skyAt,
  STEP,
  tierNow,
  visitTier,
  zoomScale,
} from '../paperScene';
import { isPaper, PAPER_NAMES, PAPER_THEMES, paperPage } from '../paperThemes';
import { ARTS, artOf, HEIGHTS, readSource } from './paperArts';

// The paper journeys (docs/journeys.md, "Paper art"), at every length a journey can have.

describe('which journeys are paper', () => {
  it('each has a scene to load, a folder and a developer page, all by its theme', () => {
    expect([...LOADED_THEMES].sort()).toEqual([...PAPER_THEMES].sort());
    for (const { name, art } of ARTS) {
      const journey = JOURNEYS.find((j) => j.theme === art.scene.theme)!;
      expect(isPaper(journey), name).toBe(true);
      expect(art.scene.direction).toBe(journey.direction);
      expect(paperPage(`/dev/${name}`)).toBe(art.scene.theme);
      expect(PAPER_NAMES[name as keyof typeof PAPER_NAMES]).toBe(art.scene.theme);
    }
    expect(paperPage('/dev/nope')).toBeUndefined();
    expect(paperPage('/dev')).toBeUndefined();
  });
});

describe.each(ARTS)('$name: its world', ({ art }) => {
  const { scene } = art;
  const up = scene.direction === 'up';

  it('has every step in order, a stretch each, inside the world', () => {
    for (const steps of LENGTHS) {
      const { height, disc, start, end, finish } = layoutOf(scene, steps);
      for (let i = 1; i < steps; i++) {
        const gap = (disc(i).y - disc(i + 1).y) * (up ? 1 : -1);
        expect(gap).toBeGreaterThanOrEqual(STEP - 0.001);
        expect(gap).toBeLessThanOrEqual(gapFor(steps) + 0.001);
      }
      for (const y of [disc(1).y, disc(steps).y, start.y, finish.y, ...(end ? [end.y] : [])]) {
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(height);
      }
      // The start is before the first step, and the finish past the last one.
      expect((start.y - disc(1).y) * (up ? 1 : -1)).toBeGreaterThan(0);
      if (end) expect((disc(steps).y - end.y) * (up ? 1 : -1)).toBeGreaterThan(0);
    }
  });

  it('keeps the traveller in view at every step and size', () => {
    for (const steps of LENGTHS)
      for (const height of HEIGHTS)
        for (let step = 0; step <= steps; step++) {
          const y = layoutOf(scene, steps).rest(step).y - scrollForStep(scene, step, steps, height);
          expect(y).toBeGreaterThan(100);
          expect(y).toBeLessThanOrEqual(height);
        }
  });

  it('fits whole under the bar when zoomed out', () => {
    for (const steps of LENGTHS)
      for (const height of [390, 844]) {
        const layout = layoutOf(scene, steps);
        expect((layout.height - layout.zoom.top) * zoomScale(scene, steps, height, 56)).toBeLessThanOrEqual(height - 56 + 0.01);
      }
  });

  it('shows only a few passers at once, and hides the rest', () => {
    for (const steps of LENGTHS) {
      const layout = layoutOf(scene, steps);
      const all = scene.passers(layout);
      expect(all.length).toBeLessThanOrEqual(18);
      for (let top = 0; top <= layout.height - 844; top += 50) expect(all.filter((p) => passerPlace(p, top, 390, 844)).length).toBeLessThanOrEqual(6);
    }
  });

  it('keeps close things to the edges, and everything else slower than them', () => {
    for (const p of scene.passers(layoutOf(scene, 30))) {
      expect(p.factor).toBeLessThanOrEqual(CLOSE);
      if (!isClose(p)) continue;
      const x = passerPlace(p, p.at, 390, 844)!.x;
      expect(Math.min(x, 390 - x)).toBeLessThanOrEqual(60);
    }
    for (const layer of scene.layers) expect(layer.factor).toBeLessThan(1);
  });

  it('is at rest at the start, its sky at that end', () => {
    for (const steps of LENGTHS)
      for (const height of HEIGHTS) {
        const layout = layoutOf(scene, steps);
        const start = up ? Math.max(0, layout.height - height) : 0;
        for (const layer of scene.layers) expect(layerAt(layer, climbedAt(scene, start, steps, height))).toBe(0);
        const range = layout.height - height;
        if (range > 0) expect([skyAt(scene, 0, steps, height), skyAt(scene, range, steps, height)]).toEqual([0, -(scene.sky.span - 1) * height + 0]);
      }
  });

  it('has a picture for everything it shows, and never a gap where a layer repeats', () => {
    const layout = layoutOf(scene, 15);
    const shown = [
      scene.sky.pic,
      ...scene.layers.flatMap((l) => [...(l.repeat ? [l.repeat.pic] : []), ...(l.pieces?.(15) ?? []).flatMap((p) => [p.pic, ...(p.on ? [p.on.cap] : [])])]),
      ...scene.wide.map((w) => w.pic),
      ...LENGTHS.flatMap((n) => scene.passers(layoutOf(scene, n)).map((p) => p.pic)),
      ...[...layout.under, ...layout.over].map((p) => p.pic),
      ...Array.from({ length: 15 }, (_, i) => [layout.step(i + 1, true), layout.step(i + 1, false)]).flat(2).map((p) => p.pic),
      ...scene.traveller.art.map((a) => a.pic),
      ...(scene.payoff.stay?.(layout) ?? []).map((p) => p.pic),
      ...(scene.payoff.burst?.(390, 300) ?? []).map((p) => p.pic),
      ...(scene.numbers ? [scene.numbers.read, scene.numbers.unread] : []),
      ...scene.needed,
      ...scene.later,
      ...scene.unfinished,
    ];
    for (const pic of shown) expect(() => pictureOf(art, pic), pic).not.toThrow();
    // And nothing baked that nothing shows.
    expect(Object.keys(art.list).filter((name) => !shown.includes(name))).toEqual([]);
  });
});

describe('Redwood stays as it was', () => {
  const { scene } = artOf('redwood');
  it('one locked stretch per book, on alternating sides, its crown under the bar', () => {
    for (const steps of LENGTHS) {
      const { disc, rest, height, finish } = layoutOf(scene, steps);
      expect(height - layoutOf(scene, steps - 1).height).toBe(STEP);
      expect(finish.y - 40).toBeCloseTo(90);
      expect(height).toBe(90 + 426 + 14 + (steps - 0.5) * 104 + 196);
      for (let i = 1; i < steps; i++) {
        expect(disc(i).y - disc(i + 1).y).toBe(STEP);
        expect(rest(i).side).toBe(-rest(i + 1).side);
      }
    }
  });
});

describe('moving on a step', () => {
  const from = { x: 106, y: 900 };
  const to = { x: -106, y: 796 };

  it('a hop starts where it was, ends where it lands, and goes over the line between', () => {
    const path = hopPath(from, to);
    expect(path[0]).toEqual({ x: from.x - to.x, y: from.y - to.y });
    expect(path.at(-1)).toEqual({ x: 0, y: 0 });
    path.slice(1, -1).forEach((p, i) => expect(p.y).toBeLessThan((from.y - to.y) * (1 - (i + 1) / (path.length - 1))));
  });

  it('a glide goes straight there, and never back', () => {
    const path = glidePath(from, to);
    expect(path[0]).toEqual({ x: from.x - to.x, y: from.y - to.y });
    expect(path.at(-1)).toEqual({ x: 0, y: 0 });
    path.slice(1).forEach((p, i) => expect(p.y).toBeLessThanOrEqual(path[i].y));
  });

  it('a short journey’s stretches widen, so it still passes every zone', () => {
    expect([3, 5, 8, 15, 30].map((n) => gapFor(n) * n)).toEqual([832, 832, 832, 1560, 3120]);
  });
});

describe('depth', () => {
  it('never moves a repeating layer more than one repeat, up or down', () => {
    for (let climbed = -6000; climbed < 6000; climbed += 37) {
      const offset = repeatOffset(climbed, 0.3, 640);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThan(640);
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

describe('loading the pictures', () => {
  it('takes 2x on the tablets and phones, 1.5x below', () => {
    expect([1, 1.5, 1.6].map(pictureScale)).toEqual(['1.5', '1.5', '1.5']);
    expect([2, 3].map(pictureScale)).toEqual(['2', '2']);
  });

  it.each(ARTS)('$name: has an address for every one, and leaves the zoomed-out view to the finish', ({ art }) => {
    for (const name of pictureNames(art, true)) for (const scale of ['1.5', '2'] as const) expect(urlOf(art, name, scale), name).toBeTruthy();
    for (const name of art.scene.later) expect(pictureNames(art, false)).not.toContain(name);
    for (const { pic } of art.scene.wide) expect(art.scene.later).toContain(pic);
    // No name of its own hides a shared one.
    for (const name of STAR_PICTURES) expect(Object.keys(art.list)).not.toContain(name);
  });

  it('gives up on the track only once all have settled without a picture it needs', () => {
    const art = artOf('redwood');
    expect(noTrack(art, { settled: false, loaded: new Set() })).toBe(false);
    expect(noTrack(art, { settled: true, loaded: new Set(['trunk']) })).toBe(true);
    expect(noTrack(art, { settled: true, loaded: new Set(['trunk', 'crown']) })).toBe(false);
  });

  it('keeps every journey’s in one cache with room for them all, outside the precache', () => {
    const config = readSource('vite.config.ts');
    expect(config).toContain(`cacheName: '${PICTURE_CACHE}'`);
    // Only the interface's own paper pieces are precached.
    expect(config.match(/globPatterns: .*/)?.[0].match(/[^']*webp[^']*/g)).toEqual(['assets/standin-*.webp']);
    const cap = Number(config.match(/journey-pictures'[\s\S]*?maxEntries: (\d+)/)?.[1]);
    const files = new Set([...ARTS.flatMap(({ name, art }) => pictureNames(art, true).map((pic) => `${name}/${pic}`)), ...STAR_PICTURES]);
    expect(cap).toBeGreaterThanOrEqual(files.size);
    expect(cap).toBeLessThanOrEqual(300);
  });
});

describe.each(ARTS)('$name: the baked pictures', ({ name, art }) => {
  const folder = new URL(`../../screens/journeys/paper/${name}/`, import.meta.url);
  const files = Object.values(art.list).flatMap((p) => Object.values(p.files));

  it('are all there, as listed, with nothing left over', () => {
    for (const f of files) {
      expect(existsSync(new URL(f.file, folder)), f.file).toBe(true);
      expect(statSync(new URL(f.file, folder)).size, f.file).toBe(f.bytes);
    }
    expect(readdirSync(folder).filter((f) => f.endsWith('.webp')).sort()).toEqual([...new Set(files.map((f) => f.file))].sort());
  });

  it('stay within the journey’s budget', () => {
    for (const scale of ['1.5', '2'] as const) {
      const used = Object.values(art.list).map((p) => p.files[scale]);
      expect(used.reduce((n, f) => n + f.bytes, 0)).toBeLessThan(700 * 1024);
      expect(used.reduce((n, f) => n + f.pixels * 4, 0)).toBeLessThan(26 * 1048576);
    }
  });
});

describe('the styles', () => {
  const css = ['paper', 'paperJourney', 'paperFinale'].map((name) => readSource(`src/screens/journeys/paper/${name}.css`)).join('');
  const theme = readSource('src/theme.css');

  it('use tokens that exist, and no colour of their own', () => {
    const own = ['--paper-scale', '--paper-centre', '--paper-track-width', '--paper-sky', '--paper-ground', '--paper-track', '--paper-sheet', '--paper-above'];
    for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) if (!own.includes(token)) expect(theme, token).toContain(`${token}:`);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it.each(ARTS)('$name: its colours are tokens that exist', ({ art: { scene } }) => {
    const layout = layoutOf(scene, 5);
    const fills = [...scene.layers.flatMap((l) => l.pieces?.(5) ?? []), ...layout.under, ...layout.over].flatMap((p) => (p.fill ? [p.fill.token] : []));
    for (const token of [...Object.values(scene.colours), ...Object.values(scene.top), ...fills, ...(scene.dim ? [scene.dim] : []), ...(scene.above ? [scene.above] : [])])
      expect(theme, token).toContain(`${token}:`);
  });

  it('never blur, filter or blend, and draw no gradient (it crashed the Chrome 103 emulator)', () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/filter\s*:|blur\(|mix-blend-mode|background-blend-mode|gradient\(/);
  });
});
