import { readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { finishPictures, noFinish, pictureNames, pictureTotals, STAR_PICTURES, TWINKLES, urlOf } from '../../screens/journeys/paper/pictures';
import shared from '../../screens/journeys/paper/shared/pictures.json';
import { finishTimes, panMs, PAYOFF_MS, STARS_MS } from '../finale';
import { addFrame, climbStops, DUSK_MS, evenly, layerStops, panCamera, passesBy, startPart, stepFromFinish, WORDS_AFTER_MS, WORDS_MS, wordsBox, zoomPlan } from '../paperMoves';
import { climbedAt, isClose, layerAt, layoutOf, LENGTHS, passerAt, passerPlace } from '../paperScene';
import { ARTS, artOf, HEIGHTS } from './paperArts';

// The paper finish's moves (docs/journeys.md, "The finish"), for every paper journey.

describe('the pan', () => {
  it('takes 3 s at 5 books and 6 s at 30', () => {
    expect([3, 4, 5, 15, 30].map(panMs)).toEqual([3000, 3000, 3000, 4200, 6000]);
    expect(finishTimes(15)).toEqual({ pan: 4800, payoff: 2000, zoom: 1500, stars: 2500 });
  });
});

describe.each(ARTS)('$name: its finish', ({ art }) => {
  const { scene } = art;
  const up = scene.direction === 'up';
  const each = (check: (steps: number, height: number) => void) => {
    for (const steps of LENGTHS) for (const height of HEIGHTS) check(steps, height);
  };

  it('pans from the start to the last step, the traveller in view all the way', () => {
    each((steps, height) => {
      const layout = layoutOf(scene, steps);
      const { from, to } = panCamera(scene, steps, height);
      if (up) expect(from + height).toBeCloseTo(layout.height);
      // Going down, only a short view starts lower than the top: to have the traveller in it.
      else expect(from).toBeCloseTo(Math.max(0, layout.rest(0).y - height * 0.92));
      expect((from - to) * (up ? 1 : -1)).toBeGreaterThanOrEqual(0);
      const last = layout.rest(steps);
      for (const stop of climbStops(scene, steps).body) {
        const y = last.y + stop.y - (from + (to - from) * stop.offset);
        expect(y).toBeGreaterThan(60);
        // On the shortest view its feet may dip past the edge as it moves: never more.
        expect(y).toBeLessThanOrEqual(height + 20);
      }
    });
  });

  it('takes every step in order, ending where the traveller rests', () => {
    for (const steps of LENGTHS) {
      const { body, facing } = climbStops(scene, steps);
      const { rest } = layoutOf(scene, steps);
      const [ground, last] = [rest(0), rest(steps)];
      expect(body[0]).toEqual({ offset: 0, x: ground.x - last.x, y: ground.y - last.y });
      expect(body.at(-1)).toEqual({ offset: 1, x: 0, y: 0 });
      expect(facing.at(-1)?.side).toBe(last.side);
      for (const list of [body, facing]) list.slice(1).forEach((stop, i) => expect(stop.offset).toBeGreaterThanOrEqual(list[i].offset));
    }
  });

  it('moves its layers without a jump: each repeat starts where the last one ended', () => {
    each((steps, height) => {
      const { from, to } = panCamera(scene, steps, height);
      for (const layer of scene.layers) {
        const stops = layerStops(scene, layer, from, to, steps, height);
        const end = layerAt(layer, climbedAt(scene, to, steps, height));
        expect(stops[0].offset).toBe(0);
        expect(stops.at(-1)?.offset).toBe(1);
        if (!layer.repeat) {
          expect(stops.at(-1)!.y).toBeCloseTo(end);
          continue;
        }
        const { period } = layer.repeat;
        expect((stops.at(-1)!.y + period) % period).toBeCloseTo(end % period);
        let climbed = 0;
        for (let i = 1; i < stops.length; i++) {
          expect(stops[i].y).toBeGreaterThanOrEqual(0);
          expect(stops[i].y).toBeLessThanOrEqual(period);
          if (stops[i].offset === stops[i - 1].offset) expect([stops[i - 1].y, stops[i].y]).toEqual(up ? [period, 0] : [0, period]);
          else climbed += stops[i].y - stops[i - 1].y;
        }
        expect(climbed).toBeCloseTo((climbedAt(scene, to, steps, height) - climbedAt(scene, from, steps, height)) * layer.factor);
      }
    });
  });

  it('leaves out only the passers that never pass the view', () => {
    const { from, to } = panCamera(scene, 30, 620);
    for (const p of scene.passers(layoutOf(scene, 30))) {
      const seen = Array.from({ length: 400 }, (_, i) => passerPlace(p, from + ((to - from) * i) / 399, 1280, 620)).some(Boolean);
      expect(passesBy(p, from, to, 1280, 620)).toBe(seen);
      expect(passerAt(p, p.at, 1280, 620).y).toBe(310);
    }
  });

  it('pays off from the last step to the finish, where the zoom-out begins, inside its time', () => {
    each((steps, height) => {
      const { rest, finish } = layoutOf(scene, steps);
      const path = evenly(scene.payoff.path(rest(steps), finish));
      expect(path[0]).toMatchObject({ offset: 0, ...stepFromFinish(scene, steps) });
      expect(path.at(-1)).toMatchObject({ offset: 1, x: 0, y: 0 });
      const { traveller, top } = zoomPlan(scene, steps, height, 60);
      expect(traveller[0].y + top).toBeCloseTo(finish.y);
      expect((panCamera(scene, steps, height).to - top) * (up ? 1 : -1)).toBeGreaterThanOrEqual(-0.001);
    });
    const { payoff } = scene;
    expect(payoff.after + payoff.ms).toBeLessThanOrEqual(PAYOFF_MS);
    expect(payoff.change ?? 0).toBeLessThanOrEqual(PAYOFF_MS);
    for (const b of [...(payoff.stay?.(layoutOf(scene, 15)) ?? []), ...(payoff.burst?.(390, 300) ?? [])]) expect(b.after + b.ms).toBeLessThanOrEqual(PAYOFF_MS);
  });

  it('bursts inside the view', () => {
    for (const width of [360, 390, 430, 768, 1280]) for (const b of scene.payoff.burst?.(width, 300) ?? []) expect(Math.abs(b.x ?? 0) + b.w! / 2).toBeLessThanOrEqual(width / 2 + 40);
  });

  it('zooms out with the world on the bottom edge and the traveller clear of the bar', () => {
    each((steps, height) => {
      const { height: tall, finish } = layoutOf(scene, steps);
      const { world, traveller } = zoomPlan(scene, steps, height, 60);
      const { least, grown = 1, height: stands } = scene.traveller;
      const end = world[1];
      expect(end.y + tall * end.scale).toBeCloseTo(height);
      expect(traveller[1].scale).toBeGreaterThanOrEqual(least);
      expect(traveller[1].scale).toBeLessThanOrEqual(Math.max(least, 0.6 * grown));
      // At the finish at both ends, so all the way.
      for (const i of [0, 1]) expect(traveller[i].y).toBeCloseTo(world[i].y + finish.y * world[i].scale);
      if (traveller[1].scale === least) expect(traveller[1].y - stands * least).toBeGreaterThanOrEqual(0);
      expect(traveller[0].y).toBeGreaterThan(Math.min(stands * grown, height) * 0.6);
      // Never a gap past the world's bottom.
      for (let p = 0; p <= 1; p += 0.1) {
        const y = world[0].y + (world[1].y - world[0].y) * p;
        const scale = 1 + (world[1].scale - 1) * p;
        expect(y + tall * scale).toBeGreaterThanOrEqual(height - 0.01);
      }
    });
  });

  it('writes the words within the view, clear of the traveller', () => {
    for (const [width, height] of [[360, 740], [390, 844], [844, 390], [800, 1100], [1280, 620]])
      for (const steps of LENGTHS.filter((n) => n >= 5)) {
        const [, end] = zoomPlan(scene, steps, height, 60).traveller;
        const head = end.y - scene.traveller.height * end.scale;
        const box = wordsBox(width, height, up ? { feet: end.y } : { head });
        expect(box.width).toBeLessThan(width);
        if (up) expect(box.top).toBeGreaterThan(end.y);
        else expect(box.top + box.height).toBeLessThanOrEqual(head);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.top + box.height).toBeLessThan(height);
        expect(box.width / box.height).toBeCloseTo(shared['well-done'].width / shared['well-done'].height);
      }
    expect(Math.max(DUSK_MS, WORDS_AFTER_MS + WORDS_MS)).toBeLessThan(STARS_MS / 2);
  });

  it('loads what it shows and the stars, never what it doesn’t, within the budget', () => {
    for (const name of STAR_PICTURES) {
      expect(pictureNames(art, true)).not.toContain(name);
      expect(finishPictures(art, 'still')).toContain(name);
    }
    const finish = finishPictures(art, 'full');
    for (const name of scene.unfinished) expect(finish).not.toContain(name);
    for (const p of scene.passers(layoutOf(scene, 30)).filter(isClose)) {
      expect(finish).toContain(p.pic);
      expect(finishPictures(art, 'no-ambient')).not.toContain(p.pic);
    }
    for (const scale of ['1.5', '2'] as const) {
      const { bytes, decoded } = pictureTotals(art, finish, scale);
      expect(bytes).toBeLessThan(700 * 1024);
      expect(decoded).toBeLessThan(26 * 1048576);
    }
  });

  it('stops when what it can’t do without didn’t load', () => {
    const all = new Set(finishPictures(art, 'full'));
    expect(noFinish(art, { arrived: false, loaded: new Set() })).toBe(false);
    expect(noFinish(art, { arrived: true, loaded: all })).toBe(false);
    for (const name of [...scene.needed, ...scene.wide.slice(0, 1).map((piece) => piece.pic), 'well-done']) expect(noFinish(art, { arrived: true, loaded: new Set([...all].filter((n) => n !== name)) }), name).toBe(true);
  });
});

describe('Redwood’s payoff', () => {
  it('bursts butterflies of both colours round the crown', () => {
    const flying = artOf('redwood').scene.payoff.burst!(390, 300);
    expect(new Set(flying.map((b) => b.pic)).size).toBe(2);
    expect(flying.filter((b) => b.y < -60).length).toBeGreaterThanOrEqual(flying.length - 2);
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
    for (const name of STAR_PICTURES) for (const scale of ['1.5', '2'] as const) expect(urlOf(artOf('redwood'), name, scale), name).toBeTruthy();
  });

  it('twinkle in a few places inside the words', () => {
    expect(TWINKLES.length).toBeLessThanOrEqual(12);
    for (const spot of TWINKLES) for (const share of spot) expect(share > 0 && share < 1).toBe(true);
  });
});
