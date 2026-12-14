import { hslToRgb, spineColours, toHex } from './coverColour';
import { spineHue } from './stackModel';

/** The theme's spine colours, as CSS gives them: --book-spine-saturation, --book-spine-lightness ("48%") and --color-on-book. */
export interface SpinePalette {
  saturation: string;
  lightness: string;
  ink: string;
}

/** "48%" as 0.48; null for anything else. */
function percent(value: string): number | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)%\s*$/.exec(value);
  return m ? Math.min(1, Math.max(0, Number(m[1]) / 100)) : null;
}

/**
 * A book spine's fill by the Bookstack's rule (pure, unit-tested; its overview and the spine
 * shelf prototype share it): the cover's own colour made fit for a spine (coverColour.spineColours)
 * when this device knows it (`known`), else a hue from the ISBN (stackModel.spineHue) at the
 * theme's spine saturation and lightness. Books look the same in both themes.
 *
 * `readable`: the ISBN's hue is darkened too, where it must be, until the ink reaches
 * MIN_CONTRAST (spineColours's guard; the hue and saturation stay). The pile draws its hues as
 * they are, and white on its yellows and greens is about 3.8:1; the spine shelf's titles are
 * small text, so it asks for this.
 */
export function bookSpineFill(isbn: string, known: string | null | undefined, palette: SpinePalette, readable = false): string {
  const own = known ? spineColours(known, palette.ink)?.spine : null;
  if (own) return own;
  const hue = spineHue(isbn);
  const plain = `hsl(${hue}, ${palette.saturation}, ${palette.lightness})`;
  const s = percent(palette.saturation);
  const l = percent(palette.lightness);
  if (!readable || s === null || l === null) return plain;
  return spineColours(toHex(hslToRgb({ h: hue, s, l })), palette.ink)?.spine ?? plain;
}
