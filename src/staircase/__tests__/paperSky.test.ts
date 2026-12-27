import { describe, expect, it } from 'vitest';
import { placeSkyArt } from '../paperSky';

const at = (over: Partial<Parameters<typeof placeSkyArt>[0]> = {}) => placeSkyArt({ width: 390, height: 600, horizon: 520, meadow: 100, ground: true, still: false, ...over });
const names = (list: ReturnType<typeof at>) => list.map((p) => p.piece);

describe('the paper pieces behind the pile', () => {
  it('has the squirrel on the grass at the bottom of the pile, on the screen', () => {
    const squirrel = at().find((p) => p.piece === 'squirrel')!;
    expect(squirrel.foot).toBeGreaterThan(520);
    expect(squirrel.x - squirrel.width / 2).toBeGreaterThanOrEqual(0);
    expect(names(at({ ground: false }))).not.toContain('squirrel');
    expect(names(at({ horizon: 5000 }))).not.toContain('squirrel');
  });

  it('leaves the sun behind on the way up', () => {
    const sun = (horizon: number) => at({ horizon }).find((p) => p.piece === 'sun')?.alpha ?? 0;
    expect(sun(520)).toBe(1);
    expect(sun(1500)).toBe(1);
    expect(names(at({ horizon: 60000 }))).toEqual([]);
  });

  it('keeps the balloon with the world when motion is reduced, slower than it otherwise', () => {
    const y = (horizon: number, still: boolean) => at({ horizon, still }).find((p) => p.piece === 'balloon')!.foot;
    expect(y(1500, true) - y(1400, true)).toBeCloseTo(100);
    expect(y(900, false) - y(800, false)).toBeCloseTo(30);
  });
});
