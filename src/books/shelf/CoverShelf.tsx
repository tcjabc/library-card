import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { VIRTUALISE_OVER } from '../listWindow';
import { preloadCovers } from './coverPreload';
import {
  cellWidth,
  centreRow,
  EAGER_ROWS,
  preloadRows,
  rowCount,
  sameWindow,
  shelfColumns,
  shelfWindow,
  travelOf,
  type Box,
  type RowWindow,
} from './shelfLayout';

/** Where one book stands: its cell (as tall as the row's covers), and whether its cover loads at once. */
export interface ShelfPlace {
  room: Box;
  eager: boolean;
  /** A box set's layers step this far up and right (--shelf-set-step, px). */
  setStep: number;
}

interface CoverShelfProps<T> {
  items: readonly T[];
  keyOf: (item: T) => string;
  /** The cover each item shows (fetched ahead of its row). */
  coverOf: (item: T) => string | null;
  /** The book (or set) in its cell: a button the size of its cover (CoverCard, ShelfSet). */
  renderItem: (item: T, place: ShelfPlace) => ReactNode;
  label?: string;
}

/** What the shelf measured: its width, a cell's least width and the covers' height, the gaps, a row's pitch. */
interface Metrics {
  width: number;
  cellMin: number;
  coverHeight: number;
  gap: number;
  setStep: number;
  /** A row's height plus the gap after it (0 until a row has been on the page). */
  pitch: number;
}

const sameMetrics = (a: Metrics, b: Metrics) =>
  a.width === b.width && a.cellMin === b.cellMin && a.coverHeight === b.coverHeight && a.gap === b.gap && a.setStep === b.setStep && a.pitch === b.pitch;

/**
 * The Covers view of My Bookshelf and Library Books (docs/layout.md): the books stand in rows of
 * covers, each row on a plank (CSS only), every cover as tall as the row (3 across upright; in the
 * landscape bands as many as fit at --shelf-cover-height). Over VIRTUALISE_OVER books only the
 * rows near the screen are on the page (rows are all one height, so that is arithmetic:
 * shelfLayout.shelfWindow); the covers of the rows beyond are fetched ahead, nearest first.
 *
 * The sizes come from the tokens: a hidden probe takes the cell's least width and the covers'
 * height from them, and the columns and every cover's box are worked out from those.
 */
export function CoverShelf<T>({ items, keyOf, coverOf, renderItem, label }: CoverShelfProps<T>) {
  const shelf = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [win, setWin] = useState<RowWindow | null>(null);
  const latest = useRef({ items, coverOf });
  const lastTop = useRef(0);
  // A layout effect, declared before the one that measures: that one runs straight after it and
  // must see these books (a passive effect would run later, and a search or filter would leave the
  // window worked out for the books before it).
  useLayoutEffect(() => {
    latest.current = { items, coverOf };
  });

  const columns = metrics && metrics.width > 0 ? shelfColumns(metrics.width, metrics.cellMin, metrics.gap) : 0;
  const rows = rowCount(items.length, columns);
  const windowed = items.length > VIRTUALISE_OVER;

  /** Reads the probe and a row, then which rows belong on the page, and fetches the next covers ahead. */
  const measure = useCallback(() => {
    const el = shelf.current;
    const p = probe.current;
    const cell = p?.firstElementChild as HTMLElement | null | undefined;
    const step = cell?.nextElementSibling as HTMLElement | null | undefined;
    if (!el || !p || !cell || !step) return;
    const gap = parseFloat(getComputedStyle(p).columnGap) || 0;
    const row = el.querySelector<HTMLElement>('.cover-shelf__row');
    const rowGap = parseFloat(getComputedStyle(el).rowGap) || 0;
    const next: Metrics = {
      width: p.getBoundingClientRect().width,
      cellMin: cell.getBoundingClientRect().width,
      coverHeight: cell.getBoundingClientRect().height,
      gap,
      setStep: step.getBoundingClientRect().width,
      pitch: row ? row.getBoundingClientRect().height + rowGap : 0,
    };
    setMetrics((prev) => (prev && sameMetrics(prev, next) ? prev : next));

    const { items: all, coverOf: cover } = latest.current;
    const cols = next.width > 0 ? shelfColumns(next.width, next.cellMin, next.gap) : 0;
    const n = rowCount(all.length, cols);
    if (!cols || !next.pitch) return;
    // Row 0 starts at the shelf's top (the rows above the window are its top padding).
    const top = -el.getBoundingClientRect().top;
    const view = window.innerHeight;
    const nextWin = all.length > VIRTUALISE_OVER ? shelfWindow(n, next.pitch, top, view) : { start: 0, end: n, padTop: 0, padBottom: 0 };
    setWin((prev) => (prev && sameWindow(prev, nextWin) ? prev : nextWin));

    const travel = travelOf(lastTop.current, top);
    lastTop.current = top;
    const urls: string[] = [];
    for (const r of preloadRows(nextWin, n, centreRow(next.pitch, top, view, n), travel)) {
      for (let i = r * cols; i < Math.min(all.length, (r + 1) * cols); i++) {
        const url = cover(all[i]);
        if (url) urls.push(url);
      }
    }
    preloadCovers(urls);
  }, []);

  // Before the first paint and after every change of the books (a filter, a search): measure again.
  useLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    const el = shelf.current;
    if (!el) return;
    let frame = 0;
    const later = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          measure();
        });
    };
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    const observer = new ResizeObserver(later);
    observer.observe(el);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later);
      window.removeEventListener('resize', later);
      observer.disconnect();
    };
  }, [measure]);

  const range = rowsToShow(windowed, win, rows, metrics?.pitch ?? 0);
  const room: Box = metrics ? { width: cellWidth(metrics.width, columns, metrics.gap), height: metrics.coverHeight } : { width: 0, height: 0 };
  const style = {
    paddingTop: range.padTop || undefined,
    paddingBottom: range.padBottom || undefined,
    '--shelf-cols': columns || undefined,
    '--shelf-row-cover': metrics ? `${metrics.coverHeight}px` : undefined,
  } as CSSProperties;

  const shown: ReactNode[] = [];
  for (let r = range.start; r < range.end; r++) {
    const cells: ReactNode[] = [];
    for (let i = r * columns; i < Math.min(items.length, (r + 1) * columns); i++) {
      const item = items[i];
      cells.push(
        <div key={keyOf(item)} role="listitem" className="cover-shelf__cell" aria-setsize={items.length} aria-posinset={i + 1}>
          {renderItem(item, { room, eager: r < EAGER_ROWS, setStep: metrics?.setStep ?? 0 })}
        </div>,
      );
    }
    shown.push(
      <div key={r} className="cover-shelf__row">
        {cells}
      </div>,
    );
  }

  return (
    <div ref={shelf} className="cover-shelf" role="list" aria-label={label} style={style}>
      <span ref={probe} className="cover-shelf__probe" aria-hidden="true">
        <span className="cover-shelf__probe-cell" />
        <span className="cover-shelf__probe-step" />
      </span>
      {shown}
    </div>
  );
}

/**
 * The rows on the page: all of a small shelf; of a big one, the window (cut to the rows there are
 * now, until it's measured again after a search took books away), or before any row has been
 * measured the first few, enough for a screen.
 */
function rowsToShow(windowed: boolean, win: RowWindow | null, rows: number, pitch: number): RowWindow {
  if (!windowed) return { start: 0, end: rows, padTop: 0, padBottom: 0 };
  if (!win || !(pitch > 0)) return { start: 0, end: Math.min(rows, EAGER_ROWS + 2), padTop: 0, padBottom: 0 };
  const end = Math.min(win.end, rows);
  const start = Math.min(win.start, Math.max(0, end - 1));
  return { start, end, padTop: start * pitch, padBottom: (rows - end) * pitch };
}
