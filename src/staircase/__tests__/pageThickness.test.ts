import { describe, expect, it } from 'vitest';
import { spineWidthScale } from '../../books/shelf/spineLayout';
import { lying } from '../../grownups/stack/myStack';
import { THICKEST, THICKNESS, THINNEST, bookThickness, pagesAtOpening, pileShape } from '../bookShapes';

const BOOK = '9780000000002';

describe('thickness from the page count', () => {
  it('more pages are never thinner, and stay between today’s limits', () => {
    const sizes = [1, 24, 32, 48, 100, 250, 600, 9999].map((p) => bookThickness(BOOK, p));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes[0]).toBeCloseTo(THINNEST);
    expect(sizes.at(-1)).toBeCloseTo(THICKEST);
    expect(sizes[4]).toBeGreaterThan(sizes[2]);
  });

  it('a book with no count keeps the thickness it had', () => {
    expect(bookThickness(BOOK, null)).toBe(bookThickness(BOOK));
    expect(pileShape(true, 's', { key: 'k', isbn: BOOK, drawnPages: null }).thickness).toBe(bookThickness(BOOK));
  });

  it('both Bookstacks and the shelf use the same thickness', () => {
    const t = bookThickness(BOOK, 300);
    expect(pileShape(true, 's', { key: 'k', isbn: BOOK, drawnPages: 300 }).thickness).toBe(t);
    expect(lying({ key: 'k', isbn: BOOK, drawnPages: 300 }).height).toBe(Math.round(t * 1.42));
    expect(spineWidthScale(BOOK, 300)).toBe(t / THICKNESS);
  });

  it('a count that arrives while a pile is open waits for the next opening', () => {
    const open = pagesAtOpening();
    expect(open(BOOK, null)).toBeNull();
    expect(open(BOOK, 300)).toBeNull();
    expect(open('other', 40)).toBe(40);
    expect(open('other', 90)).toBe(40);
    expect(pagesAtOpening()(BOOK, 300)).toBe(300);
  });
});
