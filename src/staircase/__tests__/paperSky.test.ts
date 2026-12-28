import { describe, expect, it } from 'vitest';
import { placeSkyArt, placeSquirrel } from '../paperSky';

const at = (over: Partial<Parameters<typeof placeSkyArt>[0]> = {}) => placeSkyArt({ width: 390, height: 600, horizon: 520, still: false, ...over });
const names = (list: ReturnType<typeof at>) => list.map((p) => p.piece);

describe('the paper pieces behind the pile', () => {
  it('has the squirrel on the newest book: on its top, left of the middle, or at the edge of one seen from below', () => {
    const top = { side: 'top', origin: { x: 100, y: 200 }, u: { x: 200, y: 0 }, v: { x: 0, y: 40 } };
    const front = { side: 'front', origin: { x: 100, y: 240 }, u: { x: 200, y: 0 }, v: { x: 0, y: 30 } };
    expect(placeSquirrel([front, top])).toEqual({ x: 160, foot: 220, width: 84 });
    expect(placeSquirrel([front])?.foot).toBe(240);
    expect(placeSquirrel([])).toBeNull();
  });

  it('leaves the sun behind on the way up', () => {
    const sun = (horizon: number) => at({ horizon }).find((p) => p.piece === 'sun')?.alpha ?? 0;
    expect(sun(520)).toBe(1);
    expect(sun(1500)).toBe(1);
    expect(names(at({ horizon: 60000 }))).toEqual([]);
  });

  it('keeps the balloon with the world when motion is reduced, slower than it otherwise', () => {
    const y = (horizon: number, still: boolean) => at({ horizon, still }).find((p) => p.piece === 'balloon')!.foot;
    expect(y(900, true) - y(800, true)).toBeCloseTo(100);
    expect(y(700, false) - y(600, false)).toBeCloseTo(30);
  });
});
