/** The spine shelf's spine colours (SpineRow, SpineBook3D): the Bookstack's, kept readable under white. */
import { cachedCoverLook } from '../../staircase/coverCache';
import { spineHue } from '../../staircase/stackModel';
import { bookSpineFill, type SpinePalette } from '../../staircase/spineFill';
import { parseHex } from '../../staircase/coverColour';
import type { SpineBook } from './SpineRow';

/** A spine's cloth and its lettering. */
export interface Cloth {
  fill: string;
  ink: string;
}

export interface ShelfPalette extends SpinePalette {
  /** The look's own cloths (theme.css: --spine-cloths, the grown-ups' only); none: the Bookstack's colours. */
  cloths: Cloth[];
}

/** "#56705f #f1f4e6, …" as cloths; anything unreadable is left out. */
export function parseCloths(text: string): Cloth[] {
  return text
    .split(',')
    .map((pair) => pair.trim().split(/\s+/))
    .filter((pair) => pair.length === 2 && pair.every((c) => parseHex(c)))
    .map(([fill, ink]) => ({ fill, ink }));
}

/** The cloth nearest a book's own colour (by eye: green counts most, blue least). Pure, unit-tested. */
export function nearestCloth(colour: string, cloths: readonly Cloth[]): Cloth | null {
  const own = parseHex(colour);
  if (!own) return null;
  let best: Cloth | null = null;
  let least = Infinity;
  for (const cloth of cloths) {
    const c = parseHex(cloth.fill);
    if (!c) continue;
    const far = 3 * (c.r - own.r) ** 2 + 6 * (c.g - own.g) ** 2 + (c.b - own.b) ** 2;
    if (far < least) [best, least] = [cloth, far];
  }
  return best;
}

/** The Bookstack's spine colours (theme.css: --book-spine-saturation, --book-spine-lightness, --color-on-book), read once. */
export function readPalette(): ShelfPalette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    saturation: v('--book-spine-saturation'),
    lightness: v('--book-spine-lightness'),
    ink: v('--color-on-book') || '#ffffff',
    cloths: parseCloths(v('--spine-cloths')),
  };
}

/**
 * A book's spine: in the look's cloths, the one nearest its cover's colour (or picked by its ISBN,
 * when this device doesn't know the cover); without cloths, the Bookstack's colour for it, kept
 * readable under white. `ink`: the lettering, when it isn't --color-on-book.
 */
export function spinePaintOf(book: SpineBook, palette: ShelfPalette): { fill: string; ink?: string } {
  const known = cachedCoverLook(book.coverUrl).colour;
  if (palette.cloths.length > 0) {
    const cloth = (known && nearestCloth(known, palette.cloths)) || palette.cloths[spineHue(book.seed) % palette.cloths.length];
    return { fill: cloth.fill, ink: cloth.ink };
  }
  return { fill: bookSpineFill(book.seed, known, palette, true) };
}
