import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { cssLength } from './canvasHelpers';
import { COLOURS_KEY, coverKey, parseColours, spineColours, type StoredColours } from './coverColour';
import { overviewSlabs, slabLook, slabPicks, slabSize, type CompareStack } from './compareStacks';
import { READER_COLOURS } from './stackItems';
import { spineHue } from './stackModel';
import type { StackWho } from './stackFilter';
import './stackOverview.css';

/**
 * The Bookstack's overview: every stack of the household side by side (compareStacks.ts), drawn
 * flat in 2D as loose piles of spines on the sky and the meadow of the 3D view (the --stack-*
 * tokens). Each stack is a button that opens it in the 3D view. Heights are relative to the
 * tallest stack shown; nothing is counted on screen (the buttons' names say how many books).
 *
 * Spines only: each book's colour from its ISBN (spineHue), with "Covers on the stack" the colour
 * this device already took from its cover (the colour cache, read once per opening), and the
 * reader's band. No covers are drawn and no pixels are read. One small canvas per stack, drawn
 * when the stacks, the size or the colour scheme change; nothing moves.
 */

export interface OverviewStack extends CompareStack {
  /** The name under the stack ("Family", "Me", a reader's name). */
  name: string;
  /** The button's name for screen readers ("Family, 12 books, tap to open"). */
  label: string;
}

interface StackOverviewProps {
  stacks: readonly OverviewStack[];
  /** Seeds how each book lies (the household id): the same pile every time. */
  seed: string;
  /** "Covers on the stack": spines in their covers' colours where this device knows them. */
  covers: boolean;
  /** The region's name for screen readers. */
  label: string;
  onOpen: (who: StackWho) => void;
}

interface OverviewTheme {
  saturation: string;
  lightness: string;
  onBook: string;
  shade: string;
  shadow: string;
  readers: string[];
  band: number;
  /** The widest a book is drawn (px). */
  maxBook: number;
  /** Room left above the tallest stack and under the base (px). */
  top: number;
  base: number;
}

function readTheme(): OverviewTheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const rem = parseFloat(css.fontSize) || 16;
  return {
    saturation: v('--book-spine-saturation'),
    lightness: v('--book-spine-lightness'),
    onBook: v('--color-on-book'),
    shade: v('--color-book-shade'),
    shadow: v('--stack-ground-shadow'),
    readers: Array.from({ length: READER_COLOURS }, (_, i) => v(`--reader-${i + 1}`)),
    band: cssLength(v('--book-band-width'), rem) || 10,
    maxBook: cssLength(v('--stack-overview-book-max'), rem) || 88,
    top: cssLength(v('--space-4'), rem) || 16,
    base: cssLength(v('--space-3'), rem) || 12,
  };
}

/** The device's cover colours (localStorage, as CoverArt keeps them); none without storage. */
function storedColours(): StoredColours {
  try {
    return parseColours(window.localStorage.getItem(COLOURS_KEY));
  } catch {
    return new Map();
  }
}

const RAD = Math.PI / 180;

/** One stack on its canvas: the base's shadow, then `slabs` books bottom up, `thickness` px each. */
function drawStack(
  canvas: HTMLCanvasElement,
  stack: OverviewStack,
  slabs: number,
  size: { book: number; thickness: number },
  theme: OverviewTheme,
  seed: string,
  spineOf: (isbn: string, cover: string | null | undefined) => string,
): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (width <= 0 || height <= 0) return;
  const mid = width / 2;
  const base = height - theme.base;
  const { book, thickness } = size;
  // The flat base every stack stands on (all an empty one has).
  ctx.fillStyle = theme.shadow;
  ctx.beginPath();
  ctx.ellipse(mid, base, book * 0.55, Math.max(3, thickness * 0.5), 0, 0, Math.PI * 2);
  ctx.fill();
  const picks = slabPicks(stack.items.length, slabs);
  const band = Math.min(theme.band, book * 0.14);
  const line = Math.max(1, thickness * 0.12);
  for (let j = 0; j < picks.length; j++) {
    const item = stack.items[picks[j]];
    const look = slabLook(seed, item.key);
    const bw = book * look.width;
    ctx.save();
    ctx.translate(mid + look.shift * book, base - (j + 0.5) * thickness);
    ctx.rotate(look.tilt * RAD);
    ctx.fillStyle = spineOf(item.isbn, item.cover);
    ctx.fillRect(-bw / 2, -thickness / 2, bw, thickness);
    ctx.fillStyle = theme.readers[(item.readerColour - 1 + READER_COLOURS) % READER_COLOURS] || theme.readers[0];
    ctx.fillRect(-bw / 2, -thickness / 2, band, thickness);
    ctx.fillStyle = theme.shade;
    ctx.fillRect(-bw / 2, thickness / 2 - line, bw, line);
    ctx.restore();
  }
}

export default function StackOverview({ stacks, seed, covers, label, onOpen }: StackOverviewProps) {
  const row = useRef<HTMLUListElement | null>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const theme = useRef<OverviewTheme | null>(null);
  const slabs = useMemo(() => overviewSlabs(stacks.map((s) => s.items.length)), [stacks]);
  // The cover colours this device has: read once each time the overview opens (or covers come on).
  const colours = useMemo(() => (covers ? storedColours() : null), [covers]);

  const drawAll = useCallback(() => {
    const t = (theme.current ??= readTheme());
    const first = canvases.current.find((c) => c && c.clientWidth > 0);
    if (!first) return;
    const size = slabSize(first.clientWidth, first.clientHeight - t.top - t.base, Math.max(1, ...slabs), t.maxBook);
    const spines = new Map<string, string>();
    const spineOf = (isbn: string, cover: string | null | undefined) => {
      const key = cover ? coverKey(cover) : null;
      const known = key && colours ? colours.get(key) : undefined;
      const id = `${isbn}|${known ?? ''}`;
      let fill = spines.get(id);
      if (fill === undefined) {
        fill = (known && spineColours(known, t.onBook)?.spine) || `hsl(${spineHue(isbn)}, ${t.saturation}, ${t.lightness})`;
        spines.set(id, fill);
      }
      return fill;
    };
    stacks.forEach((stack, i) => {
      const canvas = canvases.current[i];
      if (canvas) drawStack(canvas, stack, slabs[i], size, t, seed, spineOf);
    });
  }, [stacks, slabs, seed, colours]);

  // Drawn before the first paint, and again on every resize (a turn, the rail, a wider window).
  useLayoutEffect(() => {
    drawAll();
    const el = row.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const resize = new ResizeObserver(() => drawAll());
    resize.observe(el);
    return () => resize.disconnect();
  }, [drawAll]);

  // Light ↔ dark while open: the tokens again.
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      theme.current = null;
      drawAll();
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [drawAll]);

  return (
    <section className="stack-overview" aria-label={label}>
      <ul ref={row} className="stack-overview__row">
        {stacks.map((stack, i) => (
          <li key={stack.who} className="stack-overview__item">
            <button
              type="button"
              className={stack.me ? 'stack-overview__stack stack-overview__stack--me' : 'stack-overview__stack'}
              aria-label={stack.label}
              onClick={() => onOpen(stack.who)}
            >
              <span className="stack-overview__pile">
                <canvas
                  ref={(el) => {
                    canvases.current[i] = el;
                  }}
                  className="stack-overview__canvas"
                  aria-hidden="true"
                />
              </span>
              <span className="stack-overview__name" aria-hidden="true">
                <span className="stack-overview__tag">
                  <span
                    className="stack-overview__dot"
                    style={{ backgroundColor: stack.colour ? `var(--reader-${stack.colour})` : 'var(--color-brand)' }}
                  />
                  <span className="stack-overview__text">{stack.name}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
