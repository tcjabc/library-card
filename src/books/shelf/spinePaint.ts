/** The spine shelf's spine colours (SpineRow, SpineBook3D): the Bookstack's, kept readable under white. */
import { cachedCoverLook } from '../../staircase/coverCache';
import { bookSpineFill, type SpinePalette } from '../../staircase/spineFill';
import type { SpineBook } from './SpineRow';

/** The Bookstack's spine colours (theme.css: --book-spine-saturation, --book-spine-lightness, --color-on-book), read once. */
export function readPalette(): SpinePalette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    saturation: v('--book-spine-saturation'),
    lightness: v('--book-spine-lightness'),
    ink: v('--color-on-book') || '#ffffff',
  };
}

/** The Bookstack's colour for a book's spine (its cover's own when this device knows it, else its ISBN's hue), kept readable under white. */
export function spineFillOf(book: SpineBook, palette: SpinePalette): string {
  return bookSpineFill(book.seed, cachedCoverLook(book.coverUrl).colour, palette, true);
}
