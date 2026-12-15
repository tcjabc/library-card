import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cssLength } from '../../staircase/canvasHelpers';
import { budgetDue, SLOW_FRAME_MS } from '../../staircase/drawBudget';
import { BookFocus, BookFocusInfo } from '../../ui/BookFocus';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { largerCoverUrl } from '../bookFocus';
import {
  bookDepth,
  eyeOf,
  fitOut,
  flightExpanded,
  flightFromRow,
  flightInnerTransform,
  flightOuterTransform,
  footOrigin,
  inRowPose,
  overlapDelay,
  relativeToFlat,
  shadowPlace,
  slideTransform,
  tipTransform,
  type BookBox,
  type BookLook,
  type Flight,
  type FlatRise,
  type Rect,
  type Room,
  type RowPose,
  type ShelfView,
} from './book3d';
import { knownAspect, readBookTokens, readSettleMs, type BookTokens } from './book3dTokens';
import { preloadCovers } from './coverPreload';
import { ShelfCover } from './ShelfCover';
import { followSpines } from './followSpines';
import { Book3D, BookLayer, BookShadow, BookStage, BookTrack, type Part } from './SpineBook3D';
import { DEFAULT_ASPECT, type Box } from './shelfLayout';
import { coverPlace, falloffWeight, keptIndex, neighboursNearestFirst, PRELOAD_PAST_WINDOW, WINDOW_REACH, windowOrder } from './spineLayout';
import { SpineRow, type SpineBook, type SpineRowHandle } from './SpineRow';
import { readPalette } from './spinePaint';
import './spineShelf.css';

/** A book on the spine shelf, with what its panel shows (as the focus view's). */
export interface SpineShelfBook extends SpineBook {
  authors: readonly string[];
}

/** Panel above the row, or (in the landscape band) a column left of it. */
export type SpineLayout = 'top' | 'side';

/** The selected book shown as a cover in a panel by the row, or as a 3D book pulled out of it. */
export type SpineLook = 'panel' | 'book';

/** How the 3D book comes out: it slides out of the row, then tips; or it only tips, where it stands. */
export type SpinePull = 'slide' | 'tip';

interface SpineShelfProps {
  books: readonly SpineShelfBook[];
  /** The selected book's chips and buttons (the focus view's: "I read this!", Renewed / Returned, a set's "See the books"). */
  focusParts: (book: SpineShelfBook) => { chips: ReactNode; actions: ReactNode };
  layout: SpineLayout;
  look: SpineLook;
  /** The shelf's angle (degrees, the developer bar's; null: the token's, --spine-shelf-angle). */
  angle: number | null;
  pull: SpinePull;
  falloff: boolean;
  /** The developer bar's Far fade (depth shading towards the far end); optional, on by default. */
  farFade?: boolean;
  label: string;
  /**
   * The two-tier shelf (TwoTierShelf): whether this tier is the one in view and at rest (default
   * yes). Not: no book comes out, and the one out goes back into the row, `onParked` saying how long
   * that takes (ms; 0 when none was out). In view again: the selected book comes out.
   */
  active?: boolean;
  onParked?: (ms: number) => void;
  /** The selected book, each time it changes (the two-tier shelf's live region says it with the tier). */
  onSelected?: (book: SpineShelfBook | null) => void;
  /** Up and Down on the row (the two-tier shelf: to the other tier). */
  onUpDown?: (key: 'ArrowUp' | 'ArrowDown') => void;
  /** The developer bar's Neighbours: how many books each side come out with the selected one (null: the token's, less on a slow device). */
  neighbours?: number | null;
  /** The developer bar's Variation: each book a little different along the row (on by default). */
  variation?: boolean;
}

/** A 3D book in the row: which, where, and which way it is going. */
interface RowBook {
  /** Its own (the layer keeps its element, and so its transitions, from coming out to going back). */
  id: number;
  key: string;
  index: number;
  /** How far from the selected book (0: it), and its place in the window's nearest-first order. */
  rank: number;
  order: number;
  /** Moved along the row at rest (px: pushed aside), and how far back it stands (px: the variation's). */
  push: number;
  back: number;
  box: BookBox;
  flat: FlatRise;
  tokens: BookTokens;
  view: ShelfView;
  room: Room;
  look: BookLook;
  /** The row's scroll position when it came out (its track follows the row from there). */
  scrollLeft: number;
  /** Where the slide ends, and where it is at rest out of the row (book3d.ts: fitOut). */
  slid: RowPose;
  out: RowPose;
  /** Standing in for the flat spine (its first frame), out (or on its way), or going back. */
  phase: 'in' | 'out' | 'back';
  /** When it set off out (ms, performance.now). */
  outAt: number;
  /** The stages' delays this way (ms). */
  slideDelay: number;
  tipDelay: number;
  /** At its pose at once (a new size, the focus view opening before it was out). */
  instant: boolean;
  /** Back in the row, fading over the flat spine. */
  fading: boolean;
}

/** The focus view opened from the 3D book. */
interface Focus {
  key: string;
  /** The row's box on screen, its camera and the book as it was in the row: the flight starts there. */
  frame: Rect;
  view: ShelfView;
  box: BookBox;
  start: Flight;
  tokens: BookTokens;
  /** Where the focus view's cover is (the book flies there), once measured: in the row's box. */
  target: Rect | null;
  /** The 3D book square to the screen over the cover, or still out of the row. */
  expanded: boolean;
  /** The details are showing; the 3D book has handed over to the cover itself (sharp). */
  shown: boolean;
  swapped: boolean;
  closing: boolean;
  /** The 3D book moves to its next pose at once (onto the cover where a swipe down left it, as closing starts). */
  instant: boolean;
  /** Focused again when it closes (the row). */
  from: HTMLElement | null;
}

let nextId = 1;

const NO_BOOKS: RowBook[] = [];
const NO_INDEXES: number[] = [];

/** Book `b` setting off out of the row (now): after the books nearer the selected one, the slide then the tip. */
function setOff(b: RowBook): RowBook {
  const wait = b.order * b.tokens.staggerMs;
  const tipDelay = wait + (b.look.pull > 0 ? overlapDelay(b.tokens.slideMs, b.tokens.overlap) : 0);
  return { ...b, phase: 'out', outAt: performance.now(), slideDelay: wait, tipDelay, instant: false, fading: false };
}

const NO_PART: Part = { transform: 'none', origin: '0px 0px 0px', transition: 'none' };
const glide = (ms: number, delay = 0) => `transform ${Math.round(ms)}ms var(--ease-glide) ${Math.round(delay)}ms`;

/** The row book's two elements in its phase: where each is going and how. */
/** How far in front of the row's plane a book going back comes to rest (px), before the flat spine takes over. */
const BACK_IN_FRONT = 1;

/**
 * The book out of the row going back in: it tips back first (as far as it had tipped), then slides
 * in, the slide waiting for all but the overlap of the tip; `ms` until it is back.
 */
function returnTiming(now: RowBook): { slideDelay: number; ms: number } {
  const { slideMs, tipMs, overlap } = now.tokens;
  const elapsed = performance.now() - now.outAt;
  const tipped = Math.min(1, Math.max(0, (elapsed - now.tipDelay) / tipMs));
  const slideDelay = now.look.pull > 0 && tipped > 0 ? overlapDelay(tipMs * tipped, overlap) : 0;
  return { slideDelay, ms: Math.max(slideDelay + slideMs, tipMs) };
}

function rowParts(b: RowBook): { outer: Part; inner: Part; pose: RowPose } {
  const origin = footOrigin(b.box);
  // Going back it ends a hair in front of the row: where the falloff's grown neighbours overlap its
  // spine a little (as the flat row's do, which their z-order sorts) it is the one in front.
  const pose = b.phase === 'out' ? b.out : b.phase === 'back' ? { ...inRowPose(b.flat), z: BACK_IN_FRONT } : inRowPose(b.flat);
  const { slideMs, tipMs } = b.tokens;
  const moving = b.phase !== 'in' && !b.instant;
  return {
    // Inside the follow box, which rises and grows as the flat spine at rest does: the slide is what is beyond that.
    outer: { transform: slideTransform(relativeToFlat(pose, b.flat)), origin, transition: moving ? glide(slideMs, b.slideDelay) : 'none' },
    inner: { transform: tipTransform(pose), origin, transition: moving ? glide(tipMs, b.tipDelay) : 'none' },
    pose,
  };
}

/**
 * The spine shelf (prototype, #/dev/shelf; docs/layout.md): one row of spines on a plank along the
 * bottom (SpineRow), and the book in the middle shown by the row.
 *
 * The panel look: above the row (or in the landscape band, a column left of it) the book as the
 * focus view shows it, its cover big, its title, chips and buttons, changing as the row settles
 * on a book. The cover shows at once like the shelf's (its colour, then the cached -M copy, then
 * the sharper -L one faded in).
 *
 * The book look: the shelf is angled (the row turned about the selected spine, --spine-shelf-angle,
 * so the front covers face the reader a little) and there is no cover beside it. Once the row is
 * at rest the selected book comes out as a 3D book (SpineBook3D, book3d.ts): it slides straight out
 * of the row towards the reader, then, clear of it, tips its top towards the reader; going back
 * (the row moves on) it tips back first, then slides in, and the flat spine takes over (a short
 * fade). It never turns while among its neighbours. During a fling only the flat rise shows: the
 * book comes out after the settle. The title, chips and buttons stand in a slim column (above the
 * row upright). A tap on the book (or Enter on the row) opens the focus view: the book flies
 * there, moving first, then turning square to the screen and growing to the view's cover, and the
 * details fade in beside or under it; closing it (✕, Back, Escape, a swipe down, a tap outside)
 * plays it backwards. Reduced motion: a flat row, no 3D book; a tap on the selected spine opens
 * the focus view, which fades in.
 *
 * The cover window: with the selected book, its nearest --spine-window books each side (the
 * developer bar's Neighbours; one-sided at the ends) come out as 3D books too, each less far and
 * tipped less than the one before, nearest first, --duration-spine-window-stagger apart, all
 * after the settle (a fling shows only the flat rise). None ever reaches into another: each is
 * no wider than its flat book, and the row keeps its flat books apart however they move
 * (SpineRow: spacedMoves). A tap on a neighbour's book selects it (the next tap opens it). Slow
 * frames as they move take one off each side for the visit (drawBudget.ts), unless the bar
 * chose a size.
 *
 * The covers are fetched ahead, nearest first, PRELOAD_PAST_WINDOW past the window each side, then
 * the selected book's sharper copy (only it shows one). A live region says the new book's title.
 */
export function SpineShelf({ books, focusParts, layout, look, angle, pull, falloff, farFade = true, label, active = true, onParked, onSelected, onUpDown, neighbours = null, variation = true }: SpineShelfProps) {
  const [chosen, setChosen] = useState<{ key: string | null; index: number }>({ key: books[0]?.key ?? null, index: 0 });
  const [announce, setAnnounce] = useState('');
  const keys = books.map((b) => b.key);
  // The same book when it's still there (a read, a filter), else the one now in its place (a book returned).
  const selected = keptIndex(keys, chosen.key, chosen.index);
  const book = selected >= 0 ? books[selected] : null;
  const reduced = useReducedMotion();
  const solid = look === 'book' && !reduced;
  const row = useRef<SpineRowHandle | null>(null);
  const [palette] = useState(readPalette);
  /** The cover window out of the row (the selected book first), and the books on their way back in. */
  const [pulled, setPulled] = useState<RowBook[]>(NO_BOOKS);
  const [leaving, setLeaving] = useState<RowBook[]>(NO_BOOKS);
  const [focus, setFocus] = useState<Focus | null>(null);
  /** A plain focus view (reduced motion: no 3D book): the book's key, and the row to focus again. */
  const [plain, setPlain] = useState<{ key: string; from: HTMLElement | null } | null>(null);
  /** The window's size from the token, and this visit's cap on it (slow frames take one off at a time, never back). */
  const [tokenWindow] = useState(() => Math.max(0, Math.min(WINDOW_REACH, Math.round(readBookTokens().window))));
  const [cap, setCap] = useState(WINDOW_REACH);
  const size = neighbours ?? Math.min(tokenWindow, cap);
  // The 3D book switched off (the panel look, reduced motion) or on again, or another angle or way out: nothing out of the row.
  const shape = `${solid}|${angle}|${pull}|${size}|${variation}`;
  const [wasShape, setWasShape] = useState(shape);
  if (wasShape !== shape) {
    setWasShape(shape);
    setPulled(NO_BOOKS);
    setLeaving(NO_BOOKS);
    setFocus(null);
  }
  const timers = useRef<{ pull?: ReturnType<typeof setTimeout>; focus?: ReturnType<typeof setTimeout> }>({});
  /** Each book's way back in (by its id): when it is back, and when its fade is over. */
  const backTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  /** When the selection last changed (the flat rise eases in over --duration-spine-settle without the falloff). */
  const selectedAt = useRef(0);
  const live = useRef({ books, pulled, leaving, focus, solid, falloff, pull, selected, active, onParked, onSelected, size });
  useLayoutEffect(() => {
    live.current = { books, pulled, leaving, focus, solid, falloff, pull, selected, active, onParked, onSelected, size };
  });

  // Fetch the covers ahead, nearest first, past the window each side, then the selected book's sharper copy.
  useEffect(() => {
    if (selected < 0) return;
    const near = neighboursNearestFirst(selected, books.length, size + PRELOAD_PAST_WINDOW);
    const urls = near.map((i) => books[i].coverUrl).filter((u): u is string => !!u);
    const sharp = largerCoverUrl(books[selected].coverUrl);
    preloadCovers(sharp ? [...urls, sharp] : urls);
  }, [selected, books, size]);

  useEffect(() => {
    const all = timers.current;
    const back = backTimers.current;
    return () => {
      clearTimeout(all.pull);
      clearTimeout(all.focus);
      for (const t of back.values()) clearTimeout(t);
      back.clear();
    };
  }, []);

  /**
   * Slow frames while the window's books move (drawBudget.ts: averaged over a second of motion)
   * take one book off each side for the rest of the visit, one step a time, never back up. Only
   * where the developer bar hasn't chosen a size.
   */
  const meter = useRef({ until: 0, raf: 0, last: 0, ms: 0, frames: 0 });
  const watchFrames = useCallback((forMs: number) => {
    const m = meter.current;
    m.until = Math.max(m.until, performance.now() + forMs);
    if (m.raf) return;
    m.last = 0;
    const tick = (now: number) => {
      if (m.last) {
        m.ms += Math.min(100, now - m.last);
        m.frames += 1;
      }
      m.last = now;
      if (budgetDue(m.ms, m.frames)) {
        const average = m.ms / m.frames;
        m.ms = 0;
        m.frames = 0;
        if (average > SLOW_FRAME_MS) setCap((c) => Math.max(0, Math.min(c, live.current.size) - 1));
      }
      m.raf = now < m.until ? requestAnimationFrame(tick) : 0;
    };
    m.raf = requestAnimationFrame(tick);
  }, []);
  useEffect(() => () => cancelAnimationFrame(meter.current.raf), []);

  /**
   * Book `index` as a 3D book standing in for its flat book, `rank` books from the selected one:
   * where, its camera, and where it comes out to (the selected book all the way; each neighbour
   * less, and tipped less, nearest first).
   */
  const measureBook = useCallback((index: number, rank: number, order: number, aspect?: number): RowBook | null => {
    const handle = row.current;
    const el = handle?.row();
    const b = live.current.books[index];
    const spine = handle?.spineBox(index);
    if (!handle || !el || !b || !spine || spine.width === 0) return null;
    const tokens = readBookTokens(el);
    // The camera's height is the row's own perspective-origin (a share of its height: --spine-shelf-eye).
    const eyeY = parseFloat(getComputedStyle(el).perspectiveOrigin.split(' ')[1] ?? '') || 0;
    const view: ShelfView = { width: el.clientWidth, height: el.clientHeight, angle: tokens.angle, perspective: tokens.perspective, eyeY };
    const box: BookBox = { ...spine, depth: bookDepth(spine.height, aspect ?? knownAspect(b.coverUrl)) };
    // Its flat book's rise at rest: the selected one's all, a neighbour's its falloff's share (none without it).
    const rise = handle.rise();
    const weight = live.current.falloff ? falloffWeight(rank) : rank === 0 ? 1 : 0;
    const flat: FlatRise = { raise: rise.raise * weight, grow: rise.grow * weight };
    // From the row's top to the screen's bottom edge (the book may come forward over the plank).
    const room: Room = { top: 0, bottom: window.innerHeight - el.getBoundingClientRect().top };
    const pick = (list: readonly number[]) => list[Math.min(list.length - 1, rank - 1)] ?? 0;
    const share = rank === 0 ? 1 : pick(tokens.windowPull);
    const look: BookLook = { pull: live.current.pull === 'tip' ? 0 : tokens.pull * share, tilt: rank === 0 ? tokens.tilt : pick(tokens.windowTilt) };
    const push = handle.offset(index);
    const { slid, out } = fitOut(view, { ...box, left: box.left + push }, flat, look, room);
    return {
      id: nextId++,
      key: b.key,
      index,
      rank,
      order,
      push,
      back: handle.back(index),
      box,
      flat,
      tokens,
      view,
      room,
      look,
      scrollLeft: handle.scrollLeft(),
      slid,
      out,
      phase: 'in',
      outAt: 0,
      slideDelay: 0,
      tipDelay: 0,
      instant: false,
      fading: false,
    };
  }, []);

  /**
   * The window round book `index` out of the row: each book first exactly where its flat book is
   * (which hides), then out. A book still on its way back in turns round where it is instead.
   */
  const pullOut = useCallback(
    (index: number) => {
      const order = windowOrder(index, live.current.size, live.current.books.length);
      let back = live.current.leaving;
      const next: RowBook[] = [];
      order.forEach((i, k) => {
        const key = live.current.books[i]?.key;
        const old = back.find((b) => b.index === i && b.key === key);
        const m = measureBook(i, Math.abs(i - index), k, old ? old.box.depth / Math.max(1, old.box.height) : undefined);
        if (!m) return;
        if (!old) {
          next.push(m);
          return;
        }
        back = back.filter((b) => b !== old);
        clearTimeout(backTimers.current.get(old.id));
        backTimers.current.delete(old.id);
        next.push(setOff({ ...m, id: old.id }));
      });
      setLeaving(back);
      setPulled(next);
      const last = next[next.length - 1];
      if (last) watchFrames(last.order * last.tokens.staggerMs + last.tokens.slideMs + last.tokens.tipMs);
    },
    [measureBook, watchFrames],
  );

  // The frame after they stand in for the flat books, the books set off: the slide, then the tip (overlapping the slide's end).
  useEffect(() => {
    if (!pulled.some((b) => b.phase === 'in')) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setPulled((all) => (all === pulled ? all.map((b) => (b.phase === 'in' ? setOff(b) : b)) : all));
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [pulled]);

  const onRest = useCallback(
    (index: number) => {
      const { solid: on, focus: opened, pulled: now, falloff: fall, books: all, active: inView } = live.current;
      if (!on || opened || !inView) return;
      if (now[0] && now[0].index === index && now[0].key === all[index]?.key) return;
      clearTimeout(timers.current.pull);
      // Without the falloff the flat spine's rise eases in after the selection: come out once it has.
      const settle = fall ? 0 : Math.max(0, readSettleMs() - (performance.now() - selectedAt.current));
      timers.current.pull = setTimeout(() => pullOut(index), settle);
    },
    [pullOut],
  );

  /** A book on its way back is in the row: the flat book shows again under it as it fades, then it is gone. */
  const backIn = useCallback((id: number) => {
    const b = live.current.leaving.find((x) => x.id === id);
    if (!b || b.fading) return;
    setLeaving((all) => all.map((x) => (x.id === id ? { ...x, fading: true } : x)));
    clearTimeout(backTimers.current.get(id));
    backTimers.current.set(
      id,
      setTimeout(() => {
        backTimers.current.delete(id);
        setLeaving((all) => all.filter((x) => x.id !== id));
      }, b.tokens.fadeMs),
    );
  }, []);

  /** The row moves: every book out goes back in (tipping back first, then sliding in); returns how long that takes (ms). */
  const onMove = useCallback((): number => {
    clearTimeout(timers.current.pull);
    const now = live.current.pulled;
    if (now.length === 0) return 0;
    setPulled(NO_BOOKS);
    // Never set off out of the row: nothing to bring back.
    const going = now.filter((b) => b.phase === 'out');
    let longest = 0;
    const back = going.map((b) => {
      const { slideDelay, ms } = returnTiming(b);
      longest = Math.max(longest, ms);
      clearTimeout(backTimers.current.get(b.id));
      // In any case back once its time is up.
      backTimers.current.set(
        b.id,
        setTimeout(() => backIn(b.id), ms + 120),
      );
      return { ...b, phase: 'back' as const, slideDelay, tipDelay: 0, instant: false };
    });
    setLeaving((all) => [...all.filter((x) => !back.some((y) => y.index === x.index)), ...back]);
    if (longest > 0) watchFrames(longest);
    return longest;
  }, [backIn, watchFrames]);

  // The two-tier shelf: out of view, the books go back into the row (saying how long that takes);
  // in view again, the window comes out (after the rows' glide has settled).
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current === active) return;
    wasActive.current = active;
    if (active) {
      if (live.current.solid && live.current.selected >= 0) onRest(live.current.selected);
      return;
    }
    clearTimeout(timers.current.pull);
    const ms = onMove();
    live.current.onParked?.(ms);
  }, [active, onMove, onRest]);

  const onTrack = useCallback((scrollLeft: number) => {
    const el = row.current?.row();
    if (!el) return;
    for (const track of el.querySelectorAll<HTMLElement>('.book3d-track')) {
      const from = Number(track.dataset.scrollFrom);
      if (Number.isFinite(from)) track.style.transform = `translate3d(${(from - scrollLeft).toFixed(1)}px, 0px, 0px)`;
    }
    // A book on its way back that the row has carried past its end is gone at once (nothing clips the layer).
    const gone = live.current.leaving.filter((b) => Math.abs(b.scrollLeft - scrollLeft) > b.view.width / 2 - b.box.width);
    if (gone.length === 0) return;
    for (const b of gone) {
      clearTimeout(backTimers.current.get(b.id));
      backTimers.current.delete(b.id);
    }
    setLeaving((all) => all.filter((x) => !gone.some((g) => g.id === x.id)));
  }, []);

  const onLift = useCallback(() => followSpines(row.current?.row() ?? null), []);

  // A new size or a turn: the books where their spines now are, out at once.
  useEffect(() => {
    if (!solid) return;
    const again = () => {
      setLeaving(NO_BOOKS);
      const now = live.current.pulled;
      if (now.length === 0) return;
      const next: RowBook[] = [];
      for (const b of now) {
        const m = measureBook(b.index, b.rank, b.order, b.box.depth / Math.max(1, b.box.height));
        if (m) next.push({ ...m, phase: b.phase === 'in' ? 'in' : 'out', outAt: b.outAt, instant: b.phase !== 'in' });
      }
      setPulled(next);
    };
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [solid, measureBook]);

  // Another angle, way out or window (the developer bar): the window comes out again the new way.
  useEffect(() => {
    if (solid && live.current.selected >= 0) onRest(live.current.selected);
  }, [shape, solid, onRest]);

  /** Open the focus view on book `index` (the 3D book, a tap on the selected spine, Enter). */
  const open = useCallback(
    (index: number) => {
      const b = live.current.books[index];
      if (!b) return;
      const from = row.current?.listbox() ?? null;
      if (!live.current.solid) {
        setPlain({ key: b.key, from });
        return;
      }
      const el = row.current?.row();
      if (live.current.focus || !el) return;
      clearTimeout(timers.current.pull);
      let now = live.current.pulled.find((x) => x.key === b.key);
      if (!now || now.phase !== 'out') {
        const m = now ?? measureBook(index, 0, 0);
        if (!m) return;
        const out: RowBook = { ...m, phase: 'out', instant: true };
        now = out;
        setPulled((all) => [out, ...all.filter((x) => x.key !== b.key)]);
      }
      const r = el.getBoundingClientRect();
      setFocus({
        key: b.key,
        frame: { left: r.left, top: r.top, width: r.width, height: r.height },
        view: now.view,
        box: now.box,
        // Where the row's book is: pushed aside and set back as its flat book is.
        start: flightFromRow(now.view, { ...now.box, left: now.box.left + now.push }, { ...now.out, z: now.out.z - now.back }),
        tokens: now.tokens,
        target: null,
        expanded: false,
        shown: false,
        swapped: false,
        closing: false,
        instant: false,
        from,
      });
    },
    [measureBook],
  );

  // The books out of the row take no touch (a swipe or a fling that starts on one moves the row), so
  // a tap is the row's: where it lands on one (their faces hit-tested for that moment) it opens the
  // selected book, or selects a neighbour (the next tap opens it), instead of the spine under it.
  useEffect(() => {
    const el = row.current?.row();
    if (!solid || !el) return;
    const onClick = (event: MouseEvent) => {
      if (live.current.focus) return;
      const out = [...el.querySelectorAll<HTMLElement>('.book3d--tappable')];
      if (out.length === 0) return;
      for (const b of out) b.style.pointerEvents = 'auto';
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      for (const b of out) b.style.pointerEvents = '';
      const book = hit && out.find((b) => b.contains(hit));
      const index = Number(book?.closest<HTMLElement>('.book3d-follow')?.dataset.index);
      if (!book || !Number.isInteger(index)) return;
      event.preventDefault();
      event.stopPropagation();
      if (index === live.current.selected) open(index);
      else row.current?.goTo(index);
    };
    el.addEventListener('click', onClick, true);
    return () => el.removeEventListener('click', onClick, true);
  }, [solid, open]);

  const close = useCallback(() => {
    const f = live.current.focus;
    if (!f || f.closing) return;
    clearTimeout(timers.current.focus);
    if (!f.expanded) {
      setFocus(null);
      return;
    }
    // The details fade and the 3D book takes over from the cover (where it is now: a swipe down moves
    // it), then it flies back out of the row: turning back first, then moving.
    const cover = document.querySelector('.spine-focus__slot .shelf-cover')?.getBoundingClientRect();
    const target = cover && cover.width > 0 ? { left: cover.left - f.frame.left, top: cover.top - f.frame.top, width: cover.width, height: cover.height } : f.target;
    setFocus({ ...f, target, closing: true, shown: false, swapped: false, instant: true });
    timers.current.focus = setTimeout(() => {
      setFocus((x) => (x && x.closing ? { ...x, expanded: false, instant: false } : x));
      // Gone when it is back out of the row (and in any case once the flight's time is up).
      timers.current.focus = setTimeout(() => setFocus((x) => (x && x.closing ? null : x)), f.tokens.expandMs + 120);
    }, f.tokens.fadeMs);
  }, []);

  // Once the focus view's cover is measured, the book flies there (the details show once it has, or once its time is up).
  useEffect(() => {
    if (!focus || !focus.target || focus.expanded || focus.closing) return;
    const id = requestAnimationFrame(() => setFocus((f) => (f && f.target && !f.closing ? { ...f, expanded: true } : f)));
    return () => cancelAnimationFrame(id);
  }, [focus]);

  /** The dialog's 3D book has reached its pose. */
  const onFocusBookDone = useCallback(() => {
    const f = live.current.focus;
    if (!f) return;
    if (f.closing && !f.expanded) {
      setFocus(null);
      return;
    }
    if (!f.closing && f.expanded && !f.shown) {
      setFocus({ ...f, shown: true });
      clearTimeout(timers.current.focus);
      timers.current.focus = setTimeout(() => setFocus((x) => (x && x.shown && !x.closing ? { ...x, swapped: true } : x)), f.tokens.fadeMs);
    }
  }, []);

  const expandMs = focus?.tokens.expandMs ?? 0;
  const flying = !!focus && focus.expanded && !focus.shown && !focus.closing;
  useEffect(() => {
    if (!flying) return;
    const late = setTimeout(() => onFocusBookDone(), expandMs + 120);
    return () => clearTimeout(late);
  }, [flying, expandMs, onFocusBookDone]);

  const onSelect = (index: number) => {
    selectedAt.current = performance.now();
    setChosen({ key: books[index]?.key ?? null, index });
    setAnnounce(books[index]?.label ?? '');
  };

  // The selected book, to the two-tier shelf (its live region names the tier and the book).
  useEffect(() => {
    live.current.onSelected?.(book);
  }, [book]);

  const parts = book ? focusParts(book) : null;
  const focusBook = focus ? books.find((b) => b.key === focus.key) : undefined;
  const plainBook = plain ? books.find((b) => b.key === plain.key) : undefined;
  const standing = (all: readonly RowBook[]) => all.filter((b) => !b.fading && books[b.index]?.key === b.key).map((b) => b.index);
  const away = solid ? [...standing(pulled), ...standing(leaving)] : NO_INDEXES;
  const rowBooks = solid ? [...leaving, ...pulled] : NO_BOOKS;

  const layer = rowBooks.length > 0 && (
    <BookLayer>
      {rowBooks.map((b) => {
        const shown = books.find((x) => x.key === b.key);
        if (!shown) return null;
        const { outer, inner, pose } = rowParts(b);
        const back = b.phase === 'back';
        const done = () => back && backIn(b.id);
        const out = pulled.includes(b);
        const hidden = !!focus && out && b.key === focus.key;
        // Its shadow slides with it (the outer element's timing); in the row it is behind the spines.
        const shadow = <BookShadow place={shadowPlace(b.box, pose, b.push, b.back)} transition={outer.transition} hidden={hidden} fading={b.fading} />;
        return (
          <BookTrack key={b.id} from={b.scrollLeft} index={b.index} box={b.box} shadow={shadow}>
            <Book3D
              book={shown}
              palette={palette}
              box={b.box}
              place={{ left: 0, top: 0 }}
              outer={outer}
              inner={inner}
              hidden={hidden}
              fading={b.fading}
              arriving={b.phase === 'in'}
              // Its faces fade in as its slide starts (after the books nearer the selected one).
              delay={b.phase === 'out' && !b.instant ? b.slideDelay : 0}
              // Only the selected book's sharper cover: the neighbours' are smaller and turned away more.
              sharp={b.rank === 0}
              tappable={out && b.phase === 'out'}
              // Back in the row once the stage that ends last has: the slide (or the tip, where it only tips).
              onOuterEnd={b.look.pull > 0 ? done : undefined}
              onInnerEnd={b.look.pull > 0 ? undefined : done}
              onAspect={(aspect) => {
                const depth = bookDepth(b.box.height, aspect);
                if (!out || Math.abs(depth - b.box.depth) <= 0.5) return;
                setPulled((all) =>
                  all.map((p) => {
                    if (p.id !== b.id) return p;
                    const box = { ...p.box, depth };
                    return { ...p, box, ...fitOut(p.view, { ...box, left: box.left + p.push }, p.flat, p.look, p.room) };
                  }),
                );
              }}
            />
          </BookTrack>
        );
      })}
    </BookLayer>
  );

  const shelfStyle = solid && angle !== null ? ({ '--spine-shelf-angle': `${-angle}deg` } as CSSProperties) : undefined;
  const flight = focus ? (focus.expanded && focus.target ? flightExpanded(focus.view, focus.box, focus.target, focus.start.bz) : focus.start) : null;
  const lagMs = focus ? focus.tokens.expandMs * Math.min(0.9, Math.max(0, focus.tokens.turnLag)) : 0;
  const flightParts = (): { outer: Part; inner: Part } => {
    if (!focus || !flight) return { outer: NO_PART, inner: NO_PART };
    const still = !focus.target || focus.instant;
    const E = focus.tokens.expandMs;
    const opening = focus.expanded;
    return {
      // Opening, it moves first and turns after `lag`; closing, it turns back first (the same flight backwards).
      outer: { transform: flightOuterTransform(focus.view, focus.box, flight), origin: '0px 0px 0px', transition: still ? 'none' : glide(E) },
      inner: { transform: flightInnerTransform(flight), origin: footOrigin(focus.box), transition: still ? 'none' : opening ? glide(E - lagMs, lagMs) : glide(E - lagMs) },
    };
  };

  return (
    <div
      className={`spine-shelf spine-shelf--${layout} spine-shelf--${look}${solid ? ' spine-shelf--angled' : ''}${farFade ? '' : ' spine-shelf--no-fade'}`}
      style={shelfStyle}
      data-window={solid ? size : undefined}
    >
      {book && parts && (
        <section className={look === 'panel' ? 'spine-focus' : 'spine-focus spine-focus--info'} aria-label={book.title}>
          {look === 'panel' && <FocusCover key={book.key} book={book} />}
          <BookFocusInfo title={book.title} authors={book.authors} chips={parts.chips}>
            {parts.actions}
          </BookFocusInfo>
        </section>
      )}
      <SpineRow
        books={books}
        selected={selected}
        falloff={falloff}
        label={label}
        onSelect={onSelect}
        handle={row}
        away={away}
        books3d={layer}
        onMove={solid ? onMove : undefined}
        onRest={solid ? onRest : undefined}
        onTrack={solid ? onTrack : undefined}
        onLift={solid ? onLift : undefined}
        onOpen={look === 'book' ? open : undefined}
        onUpDown={onUpDown}
        vary={variation}
        angled={solid}
        angle={angle}
      />
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
      {solid && focus && focusBook && (
        <FocusView
          book={focusBook}
          parts={focusParts(focusBook)}
          from={focus.from}
          onClose={close}
          className={`book-focus--book${focus.expanded && !focus.closing ? ' book-focus--dim' : ''}${focus.shown ? ' book-focus--shown' : ''}`}
          cardStyle={{ '--cover-aspect': (focus.box.depth / focus.box.height).toFixed(4) } as CSSProperties}
          cover={
            <CoverSlot
              book={focusBook}
              hidden={!focus.swapped}
              onBox={(r) => setFocus((f) => (f && !f.closing ? { ...f, target: { left: r.left - f.frame.left, top: r.top - f.frame.top, width: r.width, height: r.height } } : f))}
            />
          }
          stage={
            <BookStage frame={focus.frame} perspective={focus.view.perspective} origin={eyeOf(focus.view)} className="book3d-stage--dialog">
              <Book3D
                book={focusBook}
                palette={palette}
                box={focus.box}
                place={{ left: 0, top: 0 }}
                {...flightParts()}
                hidden={focus.swapped}
                onOuterEnd={onFocusBookDone}
              />
            </BookStage>
          }
        />
      )}
      {plain && plainBook && (
        <FocusView
          book={plainBook}
          parts={focusParts(plainBook)}
          from={plain.from}
          onClose={() => setPlain(null)}
          className={look === 'book' ? 'book-focus--book book-focus--shown book-focus--fade' : undefined}
        />
      )}
    </div>
  );
}

/** The focus view on a shelf book, its parts the panel's. */
function FocusView({
  book,
  parts,
  from,
  onClose,
  ...extra
}: {
  book: SpineShelfBook;
  parts: { chips: ReactNode; actions: ReactNode };
  from: HTMLElement | null;
  onClose: () => void;
  cover?: ReactNode;
  stage?: ReactNode;
  className?: string;
  cardStyle?: CSSProperties;
}) {
  return (
    <BookFocus title={book.title} authors={book.authors} coverUrl={book.coverUrl} seed={book.seed} chips={parts.chips} returnFocus={from} onClose={onClose} {...extra}>
      {parts.actions}
    </BookFocus>
  );
}

/**
 * The focus view's cover when the 3D book opened it: the book's cover at the room's size, hidden
 * until the 3D book has flown onto it (then this, sharp, shows instead), measured for the flight.
 */
function CoverSlot({ book, hidden, onBox }: { book: SpineShelfBook; hidden: boolean; onBox: (box: Rect) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Box>({ width: 0, height: 0 });
  /** Its picture's shape once loaded (the cover's box changes with it). */
  const [, setAspect] = useState(0);
  const told = useRef<Rect | null>(null);

  // Measured once the dialog has a size (it opens after this mounts: showModal is its parent's effect).
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const take = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) setRoom((r) => (r.width > 0 ? r : { width, height }));
    };
    take();
    const watch = new ResizeObserver(take);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Where the cover is, each time that changes (the 3D book flies there, or on to there).
  useLayoutEffect(() => {
    const cover = area.current?.querySelector<HTMLElement>('.shelf-cover');
    if (!cover || room.width === 0) return;
    const r = cover.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const last = told.current;
    if (last && Math.abs(last.left - r.left) < 0.5 && Math.abs(last.top - r.top) < 0.5 && Math.abs(last.width - r.width) < 0.5 && Math.abs(last.height - r.height) < 0.5) return;
    told.current = { left: r.left, top: r.top, width: r.width, height: r.height };
    onBox(told.current);
  });

  return (
    <div ref={area} className={`spine-focus__slot${hidden ? ' spine-focus__slot--hidden' : ''}`}>
      {room.width > 0 && room.height > 0 && (
        <ShelfCover title={book.title} coverUrl={book.coverUrl} seed={book.seed} room={room} eager largeUrl={largerCoverUrl(book.coverUrl)} onAspect={setAspect} />
      )}
    </div>
  );
}

/**
 * The selected book's cover in the panel, as big as its area allows at its own shape. The area's
 * size is the layout's (spineShelf.css), but where it can take the cover's shape it does: the
 * panel gets the cover's shape (--spine-focus-aspect: the landscape band's panel on top makes the
 * area as wide as the cover). On a phone on its side (the panel a grid there) the cover goes
 * beside the title or above it, whichever gives the bigger cover (coverPlace: the panel's
 * data-cover-place, the text measured above the cover to know), and beside it the area is as wide
 * as the cover (--spine-focus-cover-w).
 */
function FocusCover({ book }: { book: SpineShelfBook }) {
  const area = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Box>({ width: 0, height: 0 });
  const [aspect, setAspect] = useState(DEFAULT_ASPECT);

  useLayoutEffect(() => {
    const el = area.current;
    const panel = el?.parentElement;
    if (!el || !panel) return;
    panel.style.setProperty('--spine-focus-aspect', aspect.toFixed(4));
    const css = getComputedStyle(panel);
    const text = panel.querySelector<HTMLElement>('.book-focus__text');
    if (css.display !== 'grid' || !text) {
      delete panel.dataset.coverPlace;
      return;
    }
    // Measured with the cover above the text: the text's own height, and the room the two share.
    panel.dataset.coverPlace = 'above';
    const coverRoom = el.getBoundingClientRect();
    const textRoom = text.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const rowGap = parseFloat(css.rowGap) || 0;
    const choice = coverPlace(
      aspect,
      coverRoom.width,
      coverRoom.height + textRoom.height + rowGap,
      textRoom.height,
      cssLength(css.getPropertyValue('--spine-focus-text-min'), rem) || 0,
      parseFloat(css.columnGap) || 0,
    );
    panel.style.setProperty('--spine-focus-cover-w', `${Math.floor(choice.beside.width)}px`);
    panel.dataset.coverPlace = choice.place;
  }, [aspect, room.width, room.height]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const read = () => {
      const { width, height } = el.getBoundingClientRect();
      setRoom((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={area} className="spine-focus__cover">
      {room.width > 0 && room.height > 0 && (
        <ShelfCover title={book.title} coverUrl={book.coverUrl} seed={book.seed} room={room} eager largeUrl={largerCoverUrl(book.coverUrl)} onAspect={setAspect} />
      )}
    </div>
  );
}
