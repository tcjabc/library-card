import { outward, type Travel } from '../../staircase/coverPlan';

/**
 * The cover shelf's arithmetic (pure, unit-tested; CoverShelf.tsx, docs/layout.md). The books
 * stand in rows, each row on a plank; every row is the same height, so which rows are near the
 * screen is a division, not a measurement per row.
 */

/** Rows rendered above and below the screen (px), as in the List (listWindow.ts). */
export const SHELF_OVERSCAN_PX = 800;
/** The first rows' covers load at once, not lazily: they are the first screen. */
export const EAGER_ROWS = 2;
/** Covers of up to this many rows beyond those on the page are fetched ahead, nearest first. */
export const PRELOAD_ROWS = 6;
/** At most this many covers are fetched ahead at once. */
export const PRELOAD_AT_ONCE = 4;
/** A cover's shape (width ÷ height) before it is known: the cover area's, --cover-aspect. */
export const DEFAULT_ASPECT = 2 / 3;

/** How many covers fit across: cells at least `cellMin` wide, `gap` apart (at least one). */
export function shelfColumns(width: number, cellMin: number, gap: number): number {
  if (!(width > 0) || !(cellMin > 0)) return 1;
  // A hair of slack, so a width that is exactly N cells (as in the portrait layout) gives N.
  return Math.max(1, Math.floor((width + gap + 0.5) / (cellMin + gap)));
}

/** Each cell's width once `columns` share `width`. */
export function cellWidth(width: number, columns: number, gap: number): number {
  return Math.max(0, (width - (columns - 1) * gap) / Math.max(1, columns));
}

export interface Box {
  width: number;
  height: number;
}

/**
 * A cover's size in its cell: as tall as the row when its shape allows, else as wide as the cell
 * (a wide cover, shorter, still standing on the plank). Never wider than the cell.
 */
export function coverBox(aspect: number | null, cellW: number, cellH: number): Box {
  const a = aspect && aspect > 0 && Number.isFinite(aspect) ? aspect : DEFAULT_ASPECT;
  if (cellW <= 0 || cellH <= 0) return { width: 0, height: 0 };
  if (a * cellH <= cellW) return { width: a * cellH, height: cellH };
  return { width: cellW, height: cellW / a };
}

export function rowCount(items: number, columns: number): number {
  return items > 0 ? Math.ceil(items / Math.max(1, columns)) : 0;
}

export interface RowWindow {
  /** First row on the page. */
  start: number;
  /** One past the last row on the page. */
  end: number;
  /** Space standing in for the rows above and below (px). */
  padTop: number;
  padBottom: number;
}

/**
 * The rows to put on the page: those within `overscan` of the screen. `pitch` is a row's height
 * plus the gap after it; `top` is how far the top of the screen is below the shelf's top
 * (negative: the shelf starts lower down). At least one row, so there is always one to measure.
 */
export function shelfWindow(rows: number, pitch: number, top: number, viewport: number, overscan = SHELF_OVERSCAN_PX): RowWindow {
  if (rows <= 0) return { start: 0, end: 0, padTop: 0, padBottom: 0 };
  if (!(pitch > 0)) return { start: 0, end: rows, padTop: 0, padBottom: 0 };
  const start = Math.min(rows - 1, Math.max(0, Math.floor((top - overscan) / pitch)));
  const end = Math.max(start + 1, Math.min(rows, Math.ceil((top + viewport + overscan) / pitch)));
  return { start, end, padTop: start * pitch, padBottom: (rows - end) * pitch };
}

export function sameWindow(a: RowWindow, b: RowWindow): boolean {
  return a.start === b.start && a.end === b.end && a.padTop === b.padTop && a.padBottom === b.padBottom;
}

/** Which way the shelf is scrolling: 1 down (later rows come next), -1 up, 0 at rest. */
export function travelOf(previousTop: number, top: number): Travel {
  if (top > previousTop + 0.5) return 1;
  if (top < previousTop - 0.5) return -1;
  return 0;
}

/**
 * The rows whose covers to fetch ahead: those not on the page, up to `reach` rows beyond the
 * window, nearest to the middle of the screen first (coverPlan.outward); ties go the way the
 * shelf is scrolling, and at rest the rows below come first (the way a shelf is read).
 */
export function preloadRows(
  win: Pick<RowWindow, 'start' | 'end'>,
  rows: number,
  centre: number,
  travel: Travel,
  reach = PRELOAD_ROWS,
): number[] {
  const lo = Math.max(0, win.start - reach);
  const hi = Math.min(rows, win.end + reach);
  return outward(centre, rows, travel === -1 ? -1 : 1).filter((r) => r >= lo && r < hi && (r < win.start || r >= win.end));
}

/** The row in the middle of the screen. */
export function centreRow(pitch: number, top: number, viewport: number, rows: number): number {
  if (!(pitch > 0) || rows <= 0) return 0;
  return Math.min(rows - 1, Math.max(0, Math.floor((top + viewport / 2) / pitch)));
}
