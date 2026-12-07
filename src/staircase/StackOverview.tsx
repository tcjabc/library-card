import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { cssLength } from './canvasHelpers';
import { COLOURS_KEY, coverKey, parseColours, spineColours, type StoredColours } from './coverColour';
import {
  overviewLayout,
  overviewScale,
  overviewScrollStart,
  overviewTiles,
  slabLook,
  tileSlabs,
  type CompareStack,
  type OverviewLayout,
  type OverviewRoom,
  type OverviewTile,
  type SlabLook,
} from './compareStacks';
import { READER_COLOURS } from './stackItems';
import { periodStepOf, swipeBlocked, type PeriodStep } from './stackPeriods';
import { SwipeTracker, keyStep, type SwipePoint } from './stackSwipe';
import { spineHue } from './stackModel';
import type { StackWho } from './stackFilter';
import './stackOverview.css';

/**
 * The Bookstack's overview: every stack of the household side by side (compareStacks.ts), drawn
 * flat in 2D as loose piles of spines on the sky and the meadow of the 3D view (the --stack-*
 * tokens). Each stack is a button that opens it in the 3D view. Every book is a slab, one step
 * thick in every stack, so heights compare directly; nothing is counted on screen (the buttons'
 * names say how many books).
 *
 * When the tallest stack doesn't fit, the drawing is taller than the view and scrolls vertically
 * (native scroll, pan-y, so sideways drags stay free for later gestures); it opens at the ground,
 * and the name pills stay pinned to the bottom of the view (position: sticky).
 *
 * A sideways swipe on it, or ← / → while it has the focus, steps the period (stackPeriods.ts) when
 * the WHEN filter has one to step; the scroller keeps pan-y, so vertical scrolling is the browser's
 * and a swipe never opens the stack it started on. A new period redraws once and opens at the
 * ground again; nothing moves.
 *
 * Spines only: each book's colour from its ISBN (spineHue), with "Covers on the stack" the colour
 * this device already took from its cover (the colour cache, read once per opening), and the
 * reader's band. No covers are drawn and no pixels are read. The drawing is cut into tiles
 * (overviewTiles, a phone's canvas limits), all drawn once when it opens and again only when the
 * stacks, the size, the colour scheme or the pixel ratio change; scrolling draws nothing.
 */

export interface OverviewStack extends CompareStack {
  /** The name under the stack ("Family", "Me", a reader's name). */
  name: string;
  /** Shown instead of the name when the columns are too narrow for names (a reader's avatar). */
  avatar: string;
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
  /** The period shown (stackFilter.viewKey's part): a new one opens at the ground again. */
  periodKey: string;
  /** Steps the period (+1 newer, -1 older) on a swipe or ← / →; none: nothing to step (all time). */
  onStep?: (step: PeriodStep) => void;
}

interface OverviewTheme {
  saturation: string;
  lightness: string;
  onBook: string;
  shade: string;
  shadow: string;
  readers: string[];
  band: number;
  room: OverviewRoom;
  /** The row's padding at each side (px). */
  pad: number;
  /** What a name pill needs besides its words (px): the name strip's and the pill's padding, the dot and the gap. */
  pill: number;
}

function readTheme(): OverviewTheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const rem = parseFloat(css.fontSize) || 16;
  const px = (name: string, fallback: number) => cssLength(v(name), rem) || fallback;
  const s1 = px('--space-1', 4);
  const s2 = px('--space-2', 8);
  return {
    saturation: v('--book-spine-saturation'),
    lightness: v('--book-spine-lightness'),
    onBook: v('--color-on-book'),
    shade: v('--color-book-shade'),
    shadow: v('--stack-ground-shadow'),
    readers: Array.from({ length: READER_COLOURS }, (_, i) => v(`--reader-${i + 1}`)),
    band: px('--book-band-width', 10),
    room: {
      top: px('--space-4', 16),
      base: px('--space-3', 12),
      ground: px('--stack-overview-ground', 52),
      maxBook: px('--stack-overview-book-max', 88),
      stepMin: px('--stack-overview-step-min', 6),
      stepMax: px('--stack-overview-step-max', 20),
    },
    pad: s2,
    pill: 2 * s1 + 2 * s2 + px('--space-3', 12) + s1,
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

const ratio = () => (typeof window.devicePixelRatio === 'number' ? window.devicePixelRatio : 1);

/** One book as the overview draws it: how it lies (worked out once per opening), its spine and its band. */
interface Slab {
  look: SlabLook;
  /** The tilt's cosine and sine, worked out once with the look. */
  cos: number;
  sin: number;
  isbn: string;
  cover: string | null | undefined;
  readerColour: number;
}

const RAD = Math.PI / 180;

/** One tile of the drawing: every stack's base and the slabs that reach into it. */
function drawTile(
  canvas: HTMLCanvasElement,
  tile: OverviewTile,
  width: number,
  scale: number,
  layout: OverviewLayout,
  column: number,
  stacks: readonly Slab[][],
  theme: OverviewTheme,
  spineOf: (isbn: string, cover: string | null | undefined) => string,
): void {
  const w = Math.round(width * scale);
  const h = Math.round(tile.height * scale);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Drawing coordinates are the whole drawing's (CSS px); the tile shows its own band of it.
  const top = -tile.top * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, top);
  ctx.clearRect(0, tile.top, width, tile.height);
  const { book, step, base } = layout;
  const band = Math.min(theme.band, book * 0.14);
  const line = Math.max(1, step * 0.12);
  stacks.forEach((slabs, i) => {
    const mid = theme.pad + column * (i + 0.5);
    // The flat base every stack stands on (all an empty one has).
    if (base + step >= tile.top && base - step <= tile.top + tile.height) {
      ctx.setTransform(scale, 0, 0, scale, 0, top);
      ctx.fillStyle = theme.shadow;
      ctx.beginPath();
      ctx.ellipse(mid, base, book * 0.55, Math.max(3, step * 0.5), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const [from, to] = tileSlabs(tile, base, step, slabs.length, step);
    for (let j = from; j < to; j++) {
      const slab = slabs[j];
      const bw = book * slab.look.width;
      // Moved to the slab's middle and tilted, in one transform (no save/restore per book).
      const x = mid + slab.look.shift * book;
      const y = base - (j + 0.5) * step;
      ctx.setTransform(scale * slab.cos, scale * slab.sin, -scale * slab.sin, scale * slab.cos, scale * x, scale * y + top);
      ctx.fillStyle = spineOf(slab.isbn, slab.cover);
      ctx.fillRect(-bw / 2, -step / 2, bw, step);
      ctx.fillStyle = theme.readers[(slab.readerColour - 1 + READER_COLOURS) % READER_COLOURS] || theme.readers[0];
      ctx.fillRect(-bw / 2, -step / 2, band, step);
      ctx.fillStyle = theme.shade;
      ctx.fillRect(-bw / 2, step / 2 - line, bw, line);
    }
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** The words' widest width (px) in the name pills' font, measured off screen (no pixels are read). */
function widestName(names: readonly string[], sample: Element): number {
  const css = getComputedStyle(sample);
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return 0;
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  return Math.max(0, ...names.map((name) => ctx.measureText(name).width));
}

const point = (e: PointerEvent): SwipePoint => ({ id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, primary: e.isPrimary });

export default function StackOverview({ stacks, seed, covers, label, onOpen, periodKey, onStep }: StackOverviewProps) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const tileCanvases = useRef<(HTMLCanvasElement | null)[]>([]);
  // The view's size (the scroller's), the colour scheme's tokens and the pixel ratio: what the layout needs.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [scheme, setScheme] = useState(0);
  const [dpr, setDpr] = useState(ratio);
  const theme = useMemo(() => {
    void scheme;
    return readTheme();
  }, [scheme]);
  // The cover colours this device has: read once each time the overview opens (or covers come on).
  const colours = useMemo(() => (covers ? storedColours() : null), [covers]);
  // How every book lies: worked out once per set of stacks (a book in several stacks lies the same in each).
  const slabs = useMemo(() => {
    const looks = new Map<string, SlabLook>();
    return stacks.map((stack) =>
      stack.items.map((item) => {
        let look = looks.get(item.key);
        if (!look) {
          look = slabLook(seed, item.key);
          looks.set(item.key, look);
        }
        return { look, cos: Math.cos(look.tilt * RAD), sin: Math.sin(look.tilt * RAD), isbn: item.isbn, cover: item.cover, readerColour: item.readerColour };
      }),
    );
  }, [stacks, seed]);

  // One column width for all the stacks, the layout, and the tiles it's drawn in.
  const column = size && stacks.length > 0 ? Math.max(0, size.width - 2 * theme.pad) / stacks.length : 0;
  const layout = useMemo(
    () => (size ? overviewLayout(slabs.map((s) => s.length), column, size.height, theme.room) : null),
    [size, slabs, column, theme],
  );
  const scale = size && layout ? overviewScale(dpr, size.width, layout.height) : 1;
  const tiles = useMemo(() => (size && layout ? overviewTiles(size.width, layout.height, scale) : []), [size, layout, scale]);

  // Names or avatars: avatars for every stack when any name wouldn't fit its pill.
  const [compact, setCompact] = useState(false);
  const names = stacks.map((s) => s.name).join('\n');
  useLayoutEffect(() => {
    const sample = scroller.current?.querySelector('.stack-overview__tag');
    if (!sample || column <= 0) return;
    setCompact(widestName(names.split('\n'), sample) > column - theme.pill);
  }, [names, column, theme]);

  // The view's size: measured before the first paint, then on every resize (a turn, the rail).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setSize((was) => (was && was.width === width && was.height === height ? was : { width, height }));
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  // Light ↔ dark while open: the tokens again. A new pixel ratio (zoom, another screen): drawn sharp again.
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setScheme((n) => n + 1);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    // Safari 15 knows only the -webkit- form; a query it can't read just never changes.
    const media = window.matchMedia(`(-webkit-device-pixel-ratio: ${dpr}), (resolution: ${dpr}dppx)`);
    const onChange = () => setDpr(ratio());
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [dpr]);

  // Drawn once, before the first paint, and again only when what it shows changes (never on scroll).
  useLayoutEffect(() => {
    if (!size || !layout) return;
    const spines = new Map<string, string>();
    const spineOf = (isbn: string, cover: string | null | undefined) => {
      const key = cover ? coverKey(cover) : null;
      const known = key && colours ? colours.get(key) : undefined;
      const id = `${isbn}|${known ?? ''}`;
      let fill = spines.get(id);
      if (fill === undefined) {
        fill = (known && spineColours(known, theme.onBook)?.spine) || `hsl(${spineHue(isbn)}, ${theme.saturation}, ${theme.lightness})`;
        spines.set(id, fill);
      }
      return fill;
    };
    tiles.forEach((tile, i) => {
      const canvas = tileCanvases.current[i];
      if (canvas) drawTile(canvas, tile, size.width, scale, layout, column, slabs, theme, spineOf);
    });
  }, [size, layout, tiles, scale, column, slabs, theme, colours]);

  // Opens at the ground, and again on a new period; when the size or the stacks change otherwise, it
  // stays as far above the ground as it was.
  const fromBottom = useRef(0);
  const atPeriod = useRef(periodKey);
  const height = layout?.height ?? 0;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !size) return;
    if (atPeriod.current !== periodKey) {
      atPeriod.current = periodKey;
      fromBottom.current = 0;
    }
    el.scrollTop = overviewScrollStart(height, size.height, fromBottom.current);
  }, [height, size, periodKey]);

  // Swipes (stackSwipe's classifier) and ← / → step the period. A swipe that started on a stack
  // must not open it: the click after it, if the browser sends one, is swallowed.
  const swipes = useMemo(() => new SwipeTracker(), []);
  const swallow = useRef(false);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    swallow.current = false;
    swipes.start(point(e), !onStep || swipeBlocked(e.target instanceof Element ? e.target : null));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const step = swipes.end(point(e));
    if (!step || !onStep) return;
    swallow.current = true;
    onStep(periodStepOf(step));
  };
  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (!swallow.current) return;
    swallow.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onStep || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = keyStep(e.key);
    if (!step) return;
    e.preventDefault();
    onStep(periodStepOf(step));
  };

  return (
    <section className="stack-overview" aria-label={label}>
      <div
        ref={scroller}
        className="stack-overview__scroll"
        tabIndex={onStep ? 0 : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={(e) => swipes.move(point(e))}
        onPointerUp={onPointerUp}
        onPointerCancel={(e) => swipes.cancel({ id: e.pointerId })}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        onScroll={(e) => {
          const el = e.currentTarget;
          fromBottom.current = Math.max(0, el.scrollHeight - el.clientHeight - el.scrollTop);
        }}
      >
        <div className="stack-overview__land" style={layout ? { height: layout.height } : undefined}>
          <div className="stack-overview__tiles" aria-hidden="true">
            {tiles.map((tile, i) => (
              <canvas
                key={i}
                ref={(el) => {
                  tileCanvases.current[i] = el;
                }}
                className="stack-overview__canvas"
                style={{ top: tile.top, height: tile.height }}
              />
            ))}
          </div>
          <ul className="stack-overview__row">
            {stacks.map((stack) => (
              <li key={stack.who} className="stack-overview__item">
                <button
                  type="button"
                  className={stack.me ? 'stack-overview__stack stack-overview__stack--me' : 'stack-overview__stack'}
                  aria-label={stack.label}
                  onClick={() => onOpen(stack.who)}
                >
                  <span className="stack-overview__name" aria-hidden="true">
                    <span
                      className={compact ? 'stack-overview__tag stack-overview__tag--compact' : 'stack-overview__tag'}
                      style={{ '--stack-overview-colour': stack.colour ? `var(--reader-${stack.colour})` : 'var(--color-brand)' } as CSSProperties}
                    >
                      {compact ? (
                        <span className="stack-overview__avatar">{stack.avatar}</span>
                      ) : (
                        <>
                          <span className="stack-overview__dot" />
                          <span className="stack-overview__text">{stack.name}</span>
                        </>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
