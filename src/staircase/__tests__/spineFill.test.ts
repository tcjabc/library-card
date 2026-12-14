import { describe, expect, it } from 'vitest';
import { contrastRatio, hslToRgb, MIN_CONTRAST, parseHex, rgbToHsl, spineColours } from '../coverColour';
import { bookSpineFill } from '../spineFill';
import { spineHue } from '../stackModel';

// A book spine's fill by the Bookstack's rule (spineFill.ts): the overview and the spine shelf share it.

const palette = { saturation: '48%', lightness: '36%', ink: '#ffffff' };
const white = { r: 255, g: 255, b: 255 };

describe('bookSpineFill', () => {
  it('uses the cover’s own colour made fit for a spine when this device knows it', () => {
    expect(bookSpineFill('9780000000001', '#f2d16b', palette)).toBe(spineColours('#f2d16b', '#ffffff')!.spine);
    expect(bookSpineFill('9780000000001', '#f2d16b', palette, true)).toBe(spineColours('#f2d16b', '#ffffff')!.spine);
  });

  it('else the ISBN’s hue at the theme’s saturation and lightness, as the pile draws it', () => {
    const isbn = '9780141036144';
    expect(bookSpineFill(isbn, null, palette)).toBe(`hsl(${spineHue(isbn)}, 48%, 36%)`);
    expect(bookSpineFill(isbn, 'not a colour', palette)).toBe(`hsl(${spineHue(isbn)}, 48%, 36%)`);
  });

  it('readable: white text reaches AA on every hue, the hue and saturation kept, only darker where needed', () => {
    let darkened = 0;
    for (let i = 0; i < 2000; i++) {
      const isbn = `97800000${String(i).padStart(5, '0')}`;
      const fill = parseHex(bookSpineFill(isbn, null, palette, true));
      expect(fill, isbn).not.toBeNull();
      expect(contrastRatio(fill!, white), isbn).toBeGreaterThanOrEqual(MIN_CONTRAST);
      const plain = hslToRgb({ h: spineHue(isbn), s: 0.48, l: 0.36 });
      const hsl = rgbToHsl(fill!);
      expect(hsl.l).toBeLessThanOrEqual(0.36 + 0.01);
      if (contrastRatio(plain, white) < MIN_CONTRAST) darkened++;
      else expect(hsl.l, isbn).toBeCloseTo(0.36, 1);
    }
    // The yellows and greens are the ones darkened.
    expect(darkened).toBeGreaterThan(0);
  });

  it('readable: a cover colour already passes through the same guard', () => {
    for (const colour of ['#ffff00', '#00ff88', '#88ddff', '#ffffff', '#202020']) {
      const fill = parseHex(bookSpineFill('x', colour, palette, true))!;
      expect(contrastRatio(fill, white), colour).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
