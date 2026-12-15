import { memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import type { SpinePalette } from '../../staircase/spineFill';
import { strings } from '../../strings';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { readPalette, spineFillOf } from './spinePaint';
import {
  falloffWeight,
  fractionalIndex,
  gapPush,
  glideStep,
  layerWindow,
  moves,
  nearestIndex,
  scrollLeftFor,
  SETTLE_MS,
  slipcaseWidthScale,
  spineHeightScale,
  spineWidthScale,
  stepIndex,
  type Move,
} from './spineLayout';

/** One book (or set) as the spine row shows it. */
export interface SpineBook {
  key: string;
  /** Picks the placeholder colour when this device doesn't know the cover's own (the ISBN; a set's id). */
  seed: string;
  title: string;
  coverUrl: string | null;
  /** The reader's confirmed reads, and whether a read waits for a grown-up's check. */
  count: number;
  waiting: boolean;
  /** A box set or series: a slipcase as thick as its books, with its progress on it. */
  set: { books: number; progress: string } | null;
  /** The option's name for screen readers (title and read state). */
  label: string;
}

interface SpineRowProps {
  books: readonly SpineBook[];
  /** The selected book (committed once the row settles). */
  selected: number;
  onSelect: (index: number) => void;
  /** Raise the spines near the middle as the row moves (off: only the selected one, once it settles). */
  falloff: boolean;
  label: string;
  /** The row has started to move (the reader's scroll, a glide). */
  onMove?: () => void;
  /** The row has come to rest with spine `index` in the middle (and when it opens). */
  onRest?: (index: number) => void;
  /** Every scroll position the row takes (px): the pulled-out book follows it while it goes back. */
  onTrack?: (scrollLeft: number) => void;
  /** The spines' rise, growth and push have just been written (the 3D books' follow boxes copy them). */
  onLift?: () => void;
  /** Enter or Space on the row, or a tap on the selected spine at rest: open spine `index`'s book. */
  onOpen?: (index: number) => void;
  /** The spines whose flat books are hidden (3D books stand in for them: the one out, one on its way back). */
  away?: readonly number[];
  /** The 3D books' layer (SpineBook3D's BookLayer): a sibling of the scroller in the row's 3D space, turned with the shelf. */
  books3d?: ReactNode;
  /** Up and Down go to the shelf above or below (the two-tier shelf) instead of the previous or next spine. */
  onUpDown?: (key: 'ArrowUp' | 'ArrowDown') => void;
  /** Filled with what the shelf asks of the row (SpineRowHandle). */
  handle?: RefObject<SpineRowHandle | null>;
}

/** What the shelf can ask the row. */
export interface SpineRowHandle {
  /**
   * Spine `index`'s box in the row's own coordinates (px from the scroller's box, at the scroll
   * position now: its layout box, which never moves within the row), or null. Never a screen
   * box: the angled shelf turns the row in 3D.
   */
  spineBox: (index: number) => { left: number; top: number; width: number; height: number } | null;
  /** The row (.spine-row: its box is the shelf's, the camera's and the 3D books' layer's). */
  row: () => HTMLElement | null;
  /** The selected spine's rise at rest (px) and growth (a share). */
  rise: () => { raise: number; grow: number };
  /** The scroll position now (px). */
  scrollLeft: () => number;
  /** The row's listbox (focus goes back there). */
  listbox: () => HTMLElement | null;
}

/** What the row measured: each spine's centre and width along the row, and the raise, growth and gaps (from the tokens). */
interface Measured {
  centres: number[];
  widths: number[];
  /** Each spine's book (inside the spine: the spine itself keeps still, its box never changes). */
  books: HTMLElement[];
  raise: number;
  grow: number;
  /** The gap that opens either side of the middle spine, and the row's own gap between spines (px). */
  gap: number;
  rowGap: number;
}

/** The row gliding to a scroll position (px), a frame at a time. */
interface Glide {
  raf: number;
  shown: number;
  target: number;
  last: number;
}

/**
 * The spine shelf's row (prototype, #/dev/shelf; docs/layout.md): every book's spine standing on
 * one plank, scrolling sideways. The spine in the middle is the selected book; it is raised and
 * enlarged, the nearest FALLOFF_RANGE each side less so, and its neighbours move aside to open a
 * small gap either side of it (gapShare: whole for the nearest, fading over the next few). All of
 * it is a transform, written straight to the spines' books a frame at a time: on the book inside
 * each spine, never the spine, whose box never changes.
 *
 * Coming to rest is the Bookstack camera's (camera.ts): the finger and the browser's own fling
 * move the row, and once it has been still for SETTLE_MS (Chrome 103 and Safari 15.4 have no
 * scrollend) it glides onto the nearest spine with the camera's ease (glideStep), and that book is
 * selected. No CSS scroll snap: a mandatory snap put every scroll position the glide set straight
 * back on a spine (Chrome 103), and it would end a fling with the browser's own curve instead. A
 * touch, a mouse button or the wheel stops a glide; the row settles again when it is let go. A tap
 * on a spine and the arrow keys (and Home / End) glide the same way, and select at once. Which
 * spine is in the middle is a binary search over the measured centres. Reduced motion: no glide
 * (the row jumps), and only the selected spine is raised. A listbox: the selected spine is its
 * active descendant.
 */
export function SpineRow({ books, selected, onSelect, falloff, label, onMove, onRest, onTrack, onLift, onOpen, away = NONE, books3d, onUpDown, handle }: SpineRowProps) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const measured = useRef<Measured>({
    centres: [],
    widths: [],
    books: [],
    raise: 0,
    grow: 0,
    gap: 0,
    rowGap: 0,
  });
  const lifted = useRef<Map<number, HTMLElement>>(new Map());
  /** The books that are layers now (a window round the middle, while the rise follows the row). */
  const layered = useRef<Map<number, HTMLElement>>(new Map());
  const frame = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Where a key press or a tap asked the row to go (the next key steps on from there). */
  const target = useRef<number | null>(null);
  /** From a scroll event (or a tap, a key) until the row has come to rest. */
  const moving = useRef(false);
  const glide = useRef<Glide | null>(null);
  /** The scroll position the glide set last: its own scroll event isn't the reader's. */
  const ownLeft = useRef<number | null>(null);
  /** A finger on the row: it doesn't settle under the finger. */
  const touching = useRef(false);
  const reduced = useReducedMotion();
  const [palette] = useState(readPalette);
  const idBase = useId();
  /** The spine the row is coming to rest on (the one committed last). */
  const aim = useRef(selected);
  const latest = useRef({
    onMove,
    onRest,
    onTrack,
    onLift,
    onOpen,
    selected,
    onSelect,
    falloff,
    reduced,
    count: books.length,
  });
  useLayoutEffect(() => {
    latest.current = {
      onMove,
      onRest,
      onTrack,
      onLift,
      onOpen,
      selected,
      onSelect,
      falloff,
      reduced,
      count: books.length,
    };
  });

  /**
   * Moves the spines near `position` (in spines along the row): raised and grown by their weight,
   * aside by their share of the gap's push; and puts back the rest that were moved.
   */
  const lift = useCallback((position: number) => {
    const { books: bodies, widths, raise, grow, gap, rowGap } = measured.current;
    const { falloff: fall, reduced: still } = latest.current;
    const follow = fall && !still;
    const list: Move[] = position < 0 ? [] : moves(position, bodies.length, follow);
    const middle = Math.round(position);
    const near = ((widths[middle - 1] ?? widths[middle + 1] ?? 0) + (widths[middle + 1] ?? widths[middle - 1] ?? 0)) / 2;
    const push = gapPush(gap, rowGap, grow, widths[middle] ?? 0, near, follow ? falloffWeight(1) : 0);
    const next = new Map<number, HTMLElement>();
    for (const { index, weight, share } of list) {
      const el = bodies[index];
      if (!el) continue;
      el.style.transform = `translate3d(${(push * share).toFixed(2)}px, ${(-raise * weight).toFixed(2)}px, 0) scale(${(1 + grow * weight).toFixed(4)})`;
      el.style.zIndex = String(1 + Math.round(weight * 10));
      next.set(index, el);
    }
    for (const [index, el] of lifted.current) {
      if (next.has(index)) continue;
      el.style.transform = '';
      el.style.zIndex = '';
    }
    lifted.current = next;
    latest.current.onLift?.();
  }, []);

  /**
   * Makes the books within LAYER_REACH of spine `around` layers ahead of the rise (will-change), and
   * the others not; -1 for none. Without it Chrome drew each rising book again at every new size, a
   * frame at a time (slow frames on the tablet AVD); with every book a layer, 500 books are 500 layers.
   */
  const layer = useCallback((around: number) => {
    const { books: bodies } = measured.current;
    const [from, to] = around < 0 ? [0, -1] : layerWindow(around, bodies.length);
    for (const [index, el] of layered.current) {
      if (index >= from && index <= to && bodies[index] === el) continue;
      el.style.willChange = '';
      layered.current.delete(index);
    }
    for (let index = from; index <= to; index++) {
      const el = bodies[index];
      if (!el || layered.current.has(index)) continue;
      el.style.willChange = 'transform';
      layered.current.set(index, el);
    }
  }, []);

  /** The middle of the row, along it (px from the row's start). */
  const middle = () => {
    const el = scroller.current;
    return el ? el.scrollLeft + el.clientWidth / 2 : 0;
  };

  /** The raise and the gap at rest: round the selected spine, at whole spines. */
  const liftAtRest = useCallback(
    (index: number) => {
      const { falloff: fall, reduced: still } = latest.current;
      lift(index);
      // Layers ready for the next move only where the rise follows the row.
      layer(fall && !still ? index : -1);
    },
    [lift, layer],
  );

  const measure = useCallback(() => {
    const el = scroller.current;
    const p = probe.current;
    if (!el || !p) return;
    const spines = [...el.querySelectorAll<HTMLElement>('.spine')];
    const bodies = spines.map((spine) => spine.firstElementChild as HTMLElement);
    const look = getComputedStyle(p);
    measured.current = {
      books: bodies,
      centres: spines.map((spine) => spine.offsetLeft + spine.offsetWidth / 2),
      widths: spines.map((spine) => spine.offsetWidth),
      raise: p.offsetWidth,
      grow: p.offsetHeight / 100,
      gap: parseFloat(look.marginLeft) || 0,
      rowGap: parseFloat(getComputedStyle(el).columnGap) || 0,
    };
    lifted.current = new Map([...lifted.current].filter(([index, body]) => bodies[index] === body));
  }, []);

  const stopGlide = useCallback(() => {
    const g = glide.current;
    if (!g) return;
    cancelAnimationFrame(g.raf);
    glide.current = null;
    ownLeft.current = null;
  }, []);

  /** Come to rest: nothing moving, and where a tap or a key asked is reached. */
  const rest = useCallback(() => {
    const was = moving.current;
    moving.current = false;
    target.current = null;
    if (was) latest.current.onRest?.(aim.current);
  }, []);

  /** The row starts to move (once per move). */
  const startMoving = useCallback(() => {
    if (moving.current) return;
    moving.current = true;
    latest.current.onMove?.();
  }, []);

  /**
   * Glides the row to scroll position `left` (px) with the Bookstack camera's ease, a frame at a
   * time; a glide on its way just takes the new target (a key held down). Reduced motion: at once.
   */
  const glideTo = useCallback(
    (left: number) => {
      const el = scroller.current;
      if (!el) return;
      if (latest.current.reduced) {
        stopGlide();
        el.scrollLeft = left;
        rest();
        return;
      }
      if (glide.current) {
        glide.current.target = left;
        return;
      }
      if (Math.abs(el.scrollLeft - left) < 0.5) {
        rest();
        return;
      }
      const g: Glide = { raf: 0, shown: el.scrollLeft, target: left, last: 0 };
      glide.current = g;
      startMoving();
      const tick = (now: number) => {
        if (glide.current !== g) return;
        const dt = g.last ? now - g.last : 1000 / 60;
        g.last = now;
        const next = glideStep(g.shown, g.target, dt, latest.current.reduced);
        g.shown = next.shown;
        el.scrollLeft = next.shown;
        ownLeft.current = el.scrollLeft;
        latest.current.onTrack?.(el.scrollLeft);
        const { falloff: fall, reduced: still } = latest.current;
        if (fall && !still) {
          const position = fractionalIndex(measured.current.centres, next.shown + el.clientWidth / 2);
          layer(Math.round(position));
          lift(position);
        }
        if (next.done) {
          glide.current = null;
          rest();
          return;
        }
        g.raf = requestAnimationFrame(tick);
      };
      g.raf = requestAnimationFrame(tick);
    },
    [stopGlide, rest, startMoving, layer, lift],
  );

  /** Puts spine `index` in the middle: at once, or gliding (a tap, a key, coming to rest). */
  const centreOn = useCallback(
    (index: number, smooth: boolean) => {
      const el = scroller.current;
      const centre = measured.current.centres[index];
      if (!el || centre === undefined) return;
      const left = scrollLeftFor(centre, el.clientWidth, el.scrollWidth - el.clientWidth);
      if (smooth) glideTo(left);
      else {
        stopGlide();
        el.scrollLeft = left;
        // Its scroll event is the row's own, not the reader's.
        ownLeft.current = el.scrollLeft;
      }
    },
    [glideTo, stopGlide],
  );

  /** Selects spine `index`, the raise and gap round it at rest (they follow the row while it glides). */
  const commit = useCallback(
    (index: number) => {
      if (index < 0) return;
      aim.current = index;
      const { falloff: fall, reduced: still, selected: current, onSelect: select } = latest.current;
      if (!fall || still) liftAtRest(index);
      else lift(index);
      if (index !== current) select(index);
    },
    [lift, liftAtRest],
  );

  /** The row has been still for SETTLE_MS: select the spine nearest the middle and glide it there (not under a finger). */
  const settleNow = useCallback(() => {
    if (touching.current || glide.current) return;
    const index = nearestIndex(measured.current.centres, middle());
    if (index < 0) {
      rest();
      return;
    }
    commit(index);
    centreOn(index, true);
  }, [commit, centreOn, rest]);

  // Measure before the first paint and after every change of the books (a read, a book returned):
  // the selected book in the middle. Only then: a selection the row committed itself is where the
  // row is going, and moving it there at once would cut short its glide or a fling.
  useLayoutEffect(() => {
    measure();
    const index = Math.min(latest.current.selected, books.length - 1);
    if (moving.current) {
      // A glide on its way goes on to the selected book where it now stands.
      if (glide.current && index >= 0) centreOn(index, true);
      return;
    }
    // (No scroll snap puts it back: a book gone or added moves the row's spines under the middle.)
    if (index >= 0 && target.current === null) centreOn(index, false);
    liftAtRest(index);
    aim.current = index;
    if (index >= 0) latest.current.onRest?.(index);
  }, [books, measure, centreOn, liftAtRest]);

  // The rise at rest on the selected book, and again when the falloff or reduced motion changes.
  useLayoutEffect(() => {
    if (!moving.current) liftAtRest(selected);
  }, [selected, falloff, reduced, liftAtRest]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const settleSoon = () => {
      clearTimeout(settle.current);
      settle.current = setTimeout(settleNow, SETTLE_MS);
    };
    const onScroll = () => {
      latest.current.onTrack?.(el.scrollLeft);
      // The glide's own scroll (it moves the spines itself), up to its last frame's.
      if (ownLeft.current !== null && Math.abs(el.scrollLeft - ownLeft.current) < 1.5) {
        if (!glide.current) ownLeft.current = null;
        return;
      }
      stopGlide();
      startMoving();
      if (!frame.current) {
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          const { falloff: fall, reduced: still, count } = latest.current;
          if (!fall || still) return;
          const position = fractionalIndex(measured.current.centres, middle());
          if (count === 0) return;
          layer(Math.round(position));
          lift(position);
        });
      }
      settleSoon();
    };
    // A finger down stops a glide and holds the row; let go, it settles (unless a fling scrolls on).
    const onTouchStart = () => {
      touching.current = true;
      target.current = null;
      stopGlide();
      clearTimeout(settle.current);
    };
    const onTouchEnd = (event: TouchEvent) => {
      touching.current = event.touches.length > 0;
      if (!touching.current) settleSoon();
    };
    // The wheel (a trackpad) takes the row over too; its scroll settles as any other.
    const onWheel = () => {
      target.current = null;
      stopGlide();
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: true });
    // A new size (a turn, a resized window): measure again and keep the selected book in the middle.
    const observer = new ResizeObserver(() => {
      measure();
      centreOn(latest.current.selected, false);
      liftAtRest(latest.current.selected);
    });
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
      observer.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      clearTimeout(settle.current);
      stopGlide();
    };
  }, [settleNow, stopGlide, startMoving, lift, layer, liftAtRest, measure, centreOn]);

  // The room's planes (spineShelf.css) are sized from the row's height, which the side layout sets.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const write = () => el.style.setProperty('--spine-row-h', `${el.clientHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /** A tap or a key: select spine `index` at once and glide it to the middle. */
  const goTo = (index: number) => {
    clearTimeout(settle.current);
    target.current = index;
    commit(index);
    centreOn(index, true);
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const spine = (event.target as HTMLElement).closest<HTMLElement>('.spine');
    const index = spine ? Number(spine.dataset.index) : NaN;
    if (!Number.isInteger(index)) return;
    if (index === selected && !moving.current) {
      onOpen?.(index);
      return;
    }
    goTo(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && onOpen && selected >= 0 && !event.repeat) {
      event.preventDefault();
      onOpen(selected);
      return;
    }
    if (onUpDown && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      if (!event.repeat) onUpDown(event.key);
      return;
    }
    const next = stepIndex(target.current ?? selected, event.key, books.length);
    if (next === null) return;
    event.preventDefault();
    goTo(next);
  };

  useImperativeHandle(
    handle,
    () => ({
      spineBox: (index: number) => {
        const spine = measured.current.books[index]?.parentElement;
        const el = scroller.current;
        if (!spine || !el) return null;
        return { left: spine.offsetLeft - el.scrollLeft, top: spine.offsetTop, width: spine.offsetWidth, height: spine.offsetHeight };
      },
      row: () => root.current,
      rise: () => ({ raise: measured.current.raise, grow: measured.current.grow }),
      scrollLeft: () => scroller.current?.scrollLeft ?? 0,
      listbox: () => scroller.current,
    }),
    [],
  );

  const optionId = (index: number) => `${idBase}-spine-${index}`;
  return (
    <div ref={root} className="spine-row">
      <span ref={probe} className="spine-row__probe" aria-hidden="true" />
      {/* The plank and the wall the angled row stands on and against (only the angled shelf shows them). */}
      <span className="spine-row__room" aria-hidden="true">
        <span className="spine-room__wall" />
        <span className="spine-room__plank" />
        <span className="spine-room__edge" />
      </span>
      <div
        ref={scroller}
        className={`spine-row__scroller${!falloff && !reduced ? ' spine-row__scroller--ease' : ''}`}
        role="listbox"
        aria-label={label}
        aria-orientation="horizontal"
        aria-activedescendant={selected >= 0 ? optionId(selected) : undefined}
        tabIndex={0}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          // A mouse button takes over from a glide (a finger: onTouchStart); let go, the row settles.
          if (event.pointerType === 'touch') return;
          target.current = null;
          stopGlide();
          clearTimeout(settle.current);
          settle.current = setTimeout(settleNow, SETTLE_MS);
        }}
      >
        <span className="spine-row__end" aria-hidden="true" />
        {books.map((book, index) => (
          <Spine key={book.key} book={book} index={index} id={optionId(index)} selected={index === selected} away={away.includes(index)} palette={palette} />
        ))}
        <span className="spine-row__end" aria-hidden="true" />
      </div>
      {books3d}
    </div>
  );
}

const NONE: readonly number[] = [];

const Spine = memo(function Spine({ book, index, id, selected, away, palette }: { book: SpineBook; index: number; id: string; selected: boolean; away: boolean; palette: SpinePalette }) {
  const style = {
    '--spine-w': book.set ? slipcaseWidthScale(book.set.books) : spineWidthScale(book.seed),
    '--spine-h': book.set ? 1 : spineHeightScale(book.key),
  } as CSSProperties;
  const classes = ['spine', book.set ? 'spine--set' : '', away ? 'spine--away' : ''].filter(Boolean).join(' ');
  return (
    <div id={id} className={classes} role="option" aria-selected={selected} aria-label={book.label} data-index={index} style={style}>
      <SpineFace book={book} palette={palette} className="spine__book" />
    </div>
  );
});

/**
 * A spine's face: its colour, the read tick (or a set's badge), the title down it, a set's
 * progress and the waiting mark. The row's spines and the pulled-out 3D book (SpineBook3D) draw
 * the same one.
 */
export function SpineFace({ book, palette, className, children }: { book: SpineBook; palette: SpinePalette; className: string; children?: ReactNode }) {
  const fill = useMemo(() => spineFillOf(book, palette), [book, palette]);
  return (
    <span className={className} style={{ backgroundColor: fill }}>
      {book.set ? (
        <span className="spine__badge set-badge set-badge--inline" aria-hidden="true">
          {strings.collections.setBadge}
        </span>
      ) : (
        book.count > 0 && (
          <span className="spine__read" aria-hidden="true">
            {strings.shelf.readTick}
          </span>
        )
      )}
      <span className="spine__title" aria-hidden="true">
        {book.title}
      </span>
      {book.set && (
        <span className="spine__progress" aria-hidden="true">
          {book.set.progress}
        </span>
      )}
      {book.waiting && (
        <span className="spine__waiting" aria-hidden="true">
          ⏳
        </span>
      )}
      {children}
    </span>
  );
}
