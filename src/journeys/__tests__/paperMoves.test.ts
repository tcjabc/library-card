import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { finishPictures, noFinish, PICTURE_CACHE, pictureNames, pictureTotals, STAR_PICTURES, TWINKLES, urlOf } from '../../screens/journeys/paper/pictures';
import shared from '../../screens/journeys/paper/shared/pictures.json';
import { finishTimes, panMs, PAYOFF_MS, STARS_MS } from '../finale';
import {
  addFrame,
  burst,
  BURST_AFTER_MS,
  BURST_MS,
  climbStops,
  DUSK_MS,
  LEAP_AFTER_MS,
  LEAP_MS,
  leapStops,
  panCamera,
  passesBy,
  repeatStops,
  SQUIRREL_LEAST,
  startPart,
  stepFromCrown,
  WORDS_AFTER_MS,
  WORDS_MS,
  wordsBox,
  zoomPlan,
} from '../paperMoves';
import { backdropAt, crownTop, FACTORS, FOREST_REPEAT, groundY, LENGTHS, passerAt, passerPlace, passers, restingPlace, worldHeight } from '../paperScene';

// The paper finish's moves (docs/journeys.md, "The finish").

const HEIGHTS = [390, 620, 844, 1100];
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('the pan', () => {
  it('takes 3 s at 5 books and 6 s at 30', () => {
    expect([3, 4, 5, 15, 30].map(panMs)).toEqual([3000, 3000, 3000, 4200, 6000]);
    expect(finishTimes(15)).toEqual({ pan: 4800, payoff: 2000, zoom: 1500, stars: 2500 });
  });

  it('starts on the forest floor and ends at the crown, the squirrel in view all the way', () => {
    for (const steps of LENGTHS)
      for (const height of HEIGHTS) {
        const { from, to } = panCamera(steps, height);
        expect(from + height).toBeCloseTo(worldHeight(steps));
        expect(from + height).toBeGreaterThan(groundY(steps));
        expect(from).toBeGreaterThanOrEqual(to);
        const top = restingPlace(steps, steps);
        for (const stop of climbStops(steps).body) {
          const y = top.y + stop.y - (from + (to - from) * stop.offset);
          expect(y).toBeGreaterThan(100);
          expect(y).toBeLessThanOrEqual(height);
        }
      }
  });

  it('hops from the ground to the top step, in order, ending where it rests', () => {
    for (const steps of LENGTHS) {
      const { body, facing } = climbStops(steps);
      const ground = restingPlace(0, steps);
      const top = restingPlace(steps, steps);
      expect(body[0]).toEqual({ offset: 0, x: ground.x - top.x, y: ground.y - top.y });
      expect(body.at(-1)).toEqual({ offset: 1, x: 0, y: 0 });
      expect(facing.at(-1)?.side).toBe(top.side);
      for (const list of [body, facing]) list.slice(1).forEach((stop, i) => expect(stop.offset).toBeGreaterThanOrEqual(list[i].offset));
    }
  });

  it('moves the repeating forest without a jump: each repeat starts where the last one ended', () => {
    for (const steps of LENGTHS)
      for (const height of HEIGHTS) {
        const { from, to } = panCamera(steps, height);
        const stops = repeatStops(from, to, steps, height, FACTORS.near);
        expect(stops[0]).toEqual({ offset: 0, x: 0, y: 0 });
        expect(stops.at(-1)?.offset).toBe(1);
        expect(stops.at(-1)!.y % FOREST_REPEAT).toBeCloseTo(backdropAt(to, steps, height).near);
        let climbed = 0;
        for (let i = 1; i < stops.length; i++) {
          expect(stops[i].y).toBeGreaterThanOrEqual(0);
          expect(stops[i].y).toBeLessThanOrEqual(FOREST_REPEAT);
          if (stops[i].offset === stops[i - 1].offset) expect([stops[i - 1].y, stops[i].y]).toEqual([FOREST_REPEAT, 0]);
          else climbed += stops[i].y - stops[i - 1].y;
        }
        expect(climbed).toBeCloseTo((from - to) * FACTORS.near);
      }
  });

  it('leaves out only what never passes the view', () => {
    for (const p of passers(30)) {
      const { from, to } = panCamera(30, 620);
      const seen = Array.from({ length: 400 }, (_, i) => passerPlace(p, from + ((to - from) * i) / 399, 1280, 620)).some(Boolean);
      expect(passesBy(p, from, to, 1280, 620)).toBe(seen);
      expect(passerAt(p, p.at, 1280, 620).y).toBe(310);
    }
  });
});

describe('the payoff', () => {
  it('leaps from the last step to the very top of the crown, where the zoom-out begins', () => {
    for (const steps of LENGTHS) {
      const leap = leapStops(steps);
      expect(leap[0]).toEqual({ offset: 0, ...stepFromCrown(steps) });
      expect(leap.at(-1)).toMatchObject({ offset: 1, x: 0, y: 0 });
      expect(stepFromCrown(steps).y).toBeGreaterThan(0);
      for (const height of HEIGHTS) {
        const { squirrel, top } = zoomPlan(steps, height, 60);
        expect(squirrel[0].y + top).toBeCloseTo(crownTop(steps) + 40);
        expect(panCamera(steps, height).to).toBeGreaterThanOrEqual(top);
      }
    }
  });

  it('bursts butterflies of both colours, inside the view, done before the zoom-out', () => {
    for (const width of [360, 390, 430, 768, 1280]) {
      const flying = burst(width, 300);
      expect(new Set(flying.map((b) => b.kind)).size).toBe(2);
      expect(flying.filter((b) => b.y < -60).length).toBeGreaterThanOrEqual(flying.length - 2);
      for (const b of flying) {
        expect(Math.abs(b.x) + b.size / 2).toBeLessThanOrEqual(width / 2);
        expect(BURST_AFTER_MS + b.after + BURST_MS - 135).toBeLessThan(PAYOFF_MS);
      }
    }
    expect(LEAP_AFTER_MS + LEAP_MS).toBeLessThan(PAYOFF_MS);
  });
});

describe('the zoom-out', () => {
  it('ends with the whole tree on the bottom edge and the squirrel clear of the bar', () => {
    for (const steps of LENGTHS)
      for (const height of HEIGHTS) {
        const { tree, squirrel } = zoomPlan(steps, height, 60);
        const end = tree[1];
        expect(end.y + worldHeight(steps) * end.scale).toBeCloseTo(height);
        expect(squirrel[1].scale).toBeGreaterThanOrEqual(SQUIRREL_LEAST);
        expect(squirrel[1].scale).toBeLessThanOrEqual(0.6);
        // Its feet on the crown at both ends, so all the way.
        for (const i of [0, 1]) expect(squirrel[i].y).toBeCloseTo(tree[i].y + (crownTop(steps) + 40) * tree[i].scale);
        if (squirrel[1].scale === SQUIRREL_LEAST) expect(squirrel[1].y - 134 * SQUIRREL_LEAST).toBeGreaterThanOrEqual(60 - 0.01);
      }
  });

  it('starts with the squirrel in view and never leaves a gap under the tree', () => {
    for (const steps of LENGTHS)
      for (const height of HEIGHTS) {
        const { tree, squirrel } = zoomPlan(steps, height, 60);
        expect(squirrel[0].y).toBeGreaterThan(134);
        for (let p = 0; p <= 1; p += 0.1) {
          const y = tree[0].y + (tree[1].y - tree[0].y) * p;
          const scale = 1 + (tree[1].scale - 1) * p;
          expect(y + worldHeight(steps) * scale).toBeGreaterThanOrEqual(height - 0.01);
        }
      }
  });

  it('writes the words within the view, after the dusk has begun and before the end', () => {
    for (const [width, height] of [[360, 740], [390, 844], [844, 390], [800, 1100], [1280, 620]]) for (const steps of LENGTHS.filter((n) => n >= 5)) {
      const feet = zoomPlan(steps, height, 60).squirrel[1].y;
      const box = wordsBox(width, height, feet);
      expect(box.width).toBeLessThan(width);
      expect(box.top).toBeGreaterThan(feet);
      expect(box.top + box.height).toBeLessThan(height);
      expect(box.width / box.height).toBeCloseTo(shared['well-done'].width / shared['well-done'].height);
    }
    expect(Math.max(DUSK_MS, WORDS_AFTER_MS + WORDS_MS)).toBeLessThan(STARS_MS / 2);
  });
});

describe('timing a move', () => {
  it('adds up the frames, the slowest, and the level it started and ended on', () => {
    const part = addFrame(addFrame(addFrame(startPart('full'), 16, 'full'), 50, 'no-close'), 24, 'no-close');
    expect(part).toEqual({ frames: 3, ms: 90, slowest: 50, from: 'full', to: 'no-close' });
  });
});

describe('the star pictures', () => {
  const folder = new URL('../../screens/journeys/paper/shared/', import.meta.url);
  const files = Object.values(shared).flatMap((p) => Object.values(p.files));

  it('are all there, as listed, with nothing left over', () => {
    for (const f of files) expect(statSync(new URL(f.file, folder)).size, f.file).toBe(f.bytes);
    expect(readdirSync(folder).filter((f) => f.endsWith('.webp')).sort()).toEqual([...new Set(files.map((f) => f.file))].sort());
    for (const name of STAR_PICTURES) for (const scale of ['1.5', '2'] as const) expect(urlOf(name, scale), name).toBeTruthy();
  });

  it('never load on a journey screen, only for the finish', () => {
    for (const name of STAR_PICTURES) {
      expect(pictureNames(true)).not.toContain(name);
      expect(finishPictures('still')).toContain(name);
    }
  });

  it('stop the finish when what it can’t do without didn’t load', () => {
    const all = new Set(finishPictures('full'));
    const without = (name: string) => new Set([...all].filter((n) => n !== name));
    expect(noFinish({ arrived: false, loaded: new Set() })).toBe(false);
    expect(noFinish({ arrived: true, loaded: all })).toBe(false);
    for (const name of ['trunk', 'crown', 'wide-forest', 'well-done']) expect(noFinish({ arrived: true, loaded: without(name) }), name).toBe(true);
    expect(noFinish({ arrived: true, loaded: without('cloud-small') })).toBe(false);
  });

  it('fit in the offline cache beside Redwood’s, and in the journey’s budget without what a finish never shows', () => {
    const cap = Number(read('../../../vite.config.ts').match(new RegExp(`${PICTURE_CACHE}'[\\s\\S]*?maxEntries: (\\d+)`))?.[1]);
    expect(cap).toBeGreaterThanOrEqual((pictureNames(true).length + STAR_PICTURES.length) * 2);
    const finish = finishPictures('full');
    for (const name of ['branch-left-pale', 'branch-right-pale', 'step-unread']) expect(finish).not.toContain(name);
    for (const scale of ['1.5', '2'] as const) {
      const { bytes, decoded } = pictureTotals(finish, scale);
      expect(bytes).toBeLessThan(700 * 1024);
      expect(decoded).toBeLessThan(26 * 1048576);
    }
    expect(finishPictures('no-ambient')).not.toContain('close-left');
  });

  it('twinkle in a few places inside the words', () => {
    expect(TWINKLES.length).toBeLessThanOrEqual(12);
    for (const spot of TWINKLES) for (const share of spot) expect(share > 0 && share < 1).toBe(true);
  });
});
