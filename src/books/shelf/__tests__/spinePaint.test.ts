import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHex } from '../../../staircase/coverColour';
import { nearestCloth, parseCloths } from '../spinePaint';

const cloths = parseCloths(/--spine-cloths:([^;]+);/.exec(readFileSync('src/theme.css', 'utf8'))![1]);

describe("the grown-ups' spine cloths", () => {
  it('reads all sixteen, each with lettering that can be read on it', () => {
    expect(cloths).toHaveLength(16);
    for (const { fill, ink } of cloths) expect(contrastRatio(parseHex(fill)!, parseHex(ink)!), fill).toBeGreaterThanOrEqual(4.5);
  });

  it('picks the one nearest a cover, and none for a colour it can’t read', () => {
    expect(nearestCloth('#101638', cloths)?.fill).toBe('#151a3a');
    expect(nearestCloth('#ef6a45', cloths)?.fill).toBe('#e8683f');
    expect(nearestCloth('teal', cloths)).toBeNull();
    expect(parseCloths('')).toEqual([]);
  });
});
