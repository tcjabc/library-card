/**
 * How many pages a Bookstack has, and how tall they'd be piled up (pure, unit-tested): the line
 * beside the book count and the card it opens (PagesTotal.tsx). From the page counts saved on the
 * books only (Book.pages_found and pages_set); a re-read counts its pages again, as the book does.
 */
import { fmt, strings } from '../strings';

const t = strings.staircase;
const locale = strings.app.locale;

export interface PagesTotal {
  /** Every known page in the pile. */
  pages: number;
  /** Some books on show have no count: the pile has more pages than this. */
  atLeast: boolean;
}

/** The pages of the books on show, or null when none has a count. */
export function pagesTotal(items: readonly { pages?: number | null }[]): PagesTotal | null {
  let pages = 0;
  let known = 0;
  for (const item of items) {
    if (!item.pages) continue;
    pages += item.pages;
    known++;
  }
  return known ? { pages, atLeast: known < items.length } : null;
}

/** "32 pages", "1 page". */
export function pagesText(pages: number): string {
  return pages === 1 ? t.pagesOne : fmt(t.pagesMany, { count: pages.toLocaleString(locale) });
}

/** "6,850 pages", or "at least 6,850 pages". */
export function pagesTotalText({ pages, atLeast }: PagesTotal): string {
  return atLeast ? fmt(t.pagesAtLeast, { pages: pagesText(pages) }) : pagesText(pages);
}

/** This many pages make a centimetre. */
export const PAGES_PER_CM = 200;

/** What a pile is measured against, shortest first (cm). */
export const LANDMARKS = [
  { name: 'mug', cm: 10 },
  { name: 'ruler', cm: 30 },
  { name: 'seat', cm: 45 },
  { name: 'table', cm: 75 },
  { name: 'door', cm: 200 },
  { name: 'giraffe', cm: 500 },
  { name: 'house', cm: 800 },
] as const;
export type Landmark = (typeof LANDMARKS)[number];

/** The tallest landmark the pages reach, or null when they are still under the shortest. */
export function landmarkPassed(pages: number): Landmark | null {
  return [...LANDMARKS].reverse().find((l) => pages >= l.cm * PAGES_PER_CM) ?? null;
}

/**
 * The pile's height in words: "about 34 cm", "about 1.2 m" from a metre up, "less than 1 cm" under
 * one. Rounded down, so it never claims a landmark it hasn't reached.
 */
export function heightText(pages: number): string {
  const cm = Math.floor(pages / PAGES_PER_CM);
  if (cm < 1) return t.heightTiny;
  if (cm < 100) return fmt(t.heightCm, { count: cm });
  return fmt(t.heightM, { count: (Math.floor(cm / 10) / 10).toLocaleString(locale) });
}

/** The card's line under the height. */
export function landmarkText(pages: number): string {
  const passed = landmarkPassed(pages);
  return passed ? t.tallerThan[passed.name] : t.notYetMug;
}
