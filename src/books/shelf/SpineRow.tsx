import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { cachedCoverLook } from '../../staircase/coverCache';
import { spineColours } from '../../staircase/coverColour';
import { strings } from '../../strings';
import { placeholderIndex } from '../../ui/coverTone';
import { useReducedMotion } from '../../ui/useReducedMotion';
import {
  fractionalIndex,
  lifts,
  nearestIndex,
  layerWindow,
  scrollLeftFor,
  SETTLE_MS,
  slipcaseWidthScale,
  spineHeightScale,
  spineWidthScale,
  stepIndex,
  type Lift,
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
}

/** What the row measured: each spine's centre along the row, and the raise and growth (from the tokens). */
interface Measured {
  centres: number[];
  /** Each spine's book (inside the spine: the spine itself is the snap target and must keep still). */
  books: HTMLElement[];
  raise: number;
  grow: number;
}

/**
 * The spine shelf's row (prototype, #/dev/shelf; docs/layout.md): every book's spine standing on
 * one plank, scrolling sideways with a mandatory snap to the middle. The spine in the middle is the
 * selected book; it is raised and enlarged, and the nearest FALLOFF_RANGE each side less so (a
 * transform only, written straight to the spines' books a frame at a time: on the book inside each
 * spine, never the spine, the snap target, as Chrome 103 snaps the row back to the spine it was on
 * whenever a snap target's box changes, so a transform on it stopped the row moving at all). Which spine is in the middle
 * is a binary search over the measured centres on each scroll frame; the selection is committed
 * once the row has been still for SETTLE_MS (Chrome 103 and Safari 15.4 have no scrollend). A tap
 * on a spine scrolls it to the middle (scrollTo with its worked-out position: scrollIntoView did
 * nothing there on Chrome 103). A listbox: the arrow keys (and Home / End) step one book, and the
 * selected spine is its active descendant.
 */
export function SpineRow({ books, selected, onSelect, falloff, label }: SpineRowProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const measured = useRef<Measured>({
    centres: [],
    books: [],
    raise: 0,
    grow: 0,
  });
  const lifted = useRef<Map<number, HTMLElement>>(new Map());
  /** The books that are layers now (a window round the middle, while the rise follows the row). */
  const layered = useRef<Map<number, HTMLElement>>(new Map());
  const frame = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Where a key press or a tap asked the row to go (the next key steps on from there). */
  const target = useRef<number | null>(null);
  /** From a scroll event until the row settles. */
  const moving = useRef(false);
  const reduced = useReducedMotion();
  const idBase = useId();
  const latest = useRef({
    selected,
    onSelect,
    falloff,
    reduced,
    count: books.length,
  });
  useLayoutEffect(() => {
    latest.current = {
      selected,
      onSelect,
      falloff,
      reduced,
      count: books.length,
    };
  });

  /** Raises the spines near `position` (in spines along the row) and lowers the rest that were up. */
  const lift = useCallback((list: Lift[]) => {
    const { books: bodies, raise, grow } = measured.current;
    const next = new Map<number, HTMLElement>();
    for (const { index, weight } of list) {
      const el = bodies[index];
      if (!el) continue;
      el.style.transform = `translate3d(0, ${(-raise * weight).toFixed(2)}px, 0) scale(${(1 + grow * weight).toFixed(4)})`;
      el.style.zIndex = String(1 + Math.round(weight * 10));
      next.set(index, el);
    }
    for (const [index, el] of lifted.current) {
      if (next.has(index)) continue;
      el.style.transform = '';
      el.style.zIndex = '';
    }
    lifted.current = next;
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

  /** The raise at rest: the selected spine (and, with the falloff, its neighbours) at whole spines. */
  const liftAtRest = useCallback(
    (index: number) => {
      const { falloff: fall, reduced: still } = latest.current;
      lift(index < 0 ? [] : fall ? lifts(index, measured.current.centres.length) : [{ index, weight: 1 }]);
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
    measured.current = {
      books: bodies,
      centres: spines.map((spine) => spine.offsetLeft + spine.offsetWidth / 2),
      raise: p.offsetWidth,
      grow: p.offsetHeight / 100,
    };
    lifted.current = new Map([...lifted.current].filter(([index, body]) => bodies[index] === body));
  }, []);

  /** Puts spine `index` in the middle: at once, or gliding (a tap, a key) unless reduced motion. */
  const centreOn = useCallback((index: number, glide: boolean) => {
    const el = scroller.current;
    const centre = measured.current.centres[index];
    if (!el || centre === undefined) return;
    const left = scrollLeftFor(centre, el.clientWidth, el.scrollWidth - el.clientWidth);
    if (glide && !latest.current.reduced) el.scrollTo({ left, behavior: 'smooth' });
    else el.scrollLeft = left;
  }, []);

  const commit = useCallback(() => {
    const index = nearestIndex(measured.current.centres, middle());
    moving.current = false;
    // Arrived where a key or a tap asked (a slow frame can commit on the way: the next key still steps on from there).
    if (target.current === index) target.current = null;
    if (index < 0) return;
    const { falloff: fall, reduced: still, selected: current, onSelect: select } = latest.current;
    // While moving, the falloff follows the row; at rest (and always without it, or for reduced motion) it sits on whole spines.
    if (!fall || still) liftAtRest(index);
    else lift(lifts(index, measured.current.centres.length));
    if (index !== current) select(index);
  }, [lift, liftAtRest]);

  // Measure before the first paint and after every change of the books (a read, a book returned):
  // the selected book in the middle. Only then: a selection the row committed itself is where the
  // row is, and moving it there again would cut short a glide or a fling that a slow frame
  // committed on the way.
  useLayoutEffect(() => {
    measure();
    if (moving.current) return;
    const index = Math.min(latest.current.selected, books.length - 1);
    if (index >= 0 && target.current === null && nearestIndex(measured.current.centres, middle()) !== index) centreOn(index, false);
    liftAtRest(index);
  }, [books, measure, centreOn, liftAtRest]);

  // The rise at rest on the selected book, and again when the falloff or reduced motion changes.
  useLayoutEffect(() => {
    if (!moving.current) liftAtRest(selected);
  }, [selected, falloff, reduced, liftAtRest]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      moving.current = true;
      if (!frame.current) {
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          const { falloff: fall, reduced: still, count } = latest.current;
          if (!fall || still) return;
          const position = fractionalIndex(measured.current.centres, middle());
          layer(Math.round(position));
          lift(lifts(position, count));
        });
      }
      clearTimeout(settle.current);
      settle.current = setTimeout(commit, SETTLE_MS);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    // A new size (a turn, a resized window): measure again and keep the selected book in the middle.
    const observer = new ResizeObserver(() => {
      measure();
      centreOn(latest.current.selected, false);
      liftAtRest(latest.current.selected);
    });
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      clearTimeout(settle.current);
    };
  }, [commit, lift, layer, liftAtRest, measure, centreOn]);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const spine = (event.target as HTMLElement).closest<HTMLElement>('.spine');
    const index = spine ? Number(spine.dataset.index) : NaN;
    if (!Number.isInteger(index) || index === nearestIndex(measured.current.centres, middle())) return;
    target.current = index;
    centreOn(index, true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = stepIndex(target.current ?? selected, event.key, books.length);
    if (next === null) return;
    event.preventDefault();
    target.current = next;
    centreOn(next, true);
  };

  const optionId = (index: number) => `${idBase}-spine-${index}`;
  return (
    <div className="spine-row">
      <span ref={probe} className="spine-row__probe" aria-hidden="true" />
      <div
        ref={scroller}
        className="spine-row__scroller"
        role="listbox"
        aria-label={label}
        aria-orientation="horizontal"
        aria-activedescendant={selected >= 0 ? optionId(selected) : undefined}
        tabIndex={0}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onPointerDown={() => {
          // A finger (or a mouse) takes over from a key press or a tap still on its way.
          target.current = null;
        }}
      >
        <span className="spine-row__end" aria-hidden="true" />
        {books.map((book, index) => (
          <Spine key={book.key} book={book} index={index} id={optionId(index)} selected={index === selected} />
        ))}
        <span className="spine-row__end" aria-hidden="true" />
      </div>
    </div>
  );
}

/** A spine's fill: the cover's own colour made fit for a spine (as the Bookstack's), else a placeholder tone. */
function spinePaint(book: SpineBook): { colour: string | null; tone: number } {
  const look = cachedCoverLook(book.coverUrl);
  const colours = look.colour ? spineColours(look.colour) : null;
  return colours ? { colour: colours.spine, tone: 0 } : { colour: null, tone: placeholderIndex(book.seed) };
}

const Spine = memo(function Spine({ book, index, id, selected }: { book: SpineBook; index: number; id: string; selected: boolean }) {
  const paint = useMemo(() => spinePaint(book), [book]);
  const style = {
    '--spine-w': book.set ? slipcaseWidthScale(book.set.books) : spineWidthScale(book.seed),
    '--spine-h': book.set ? 1 : spineHeightScale(book.key),
  } as CSSProperties;
  const classes = ['spine', paint.colour ? 'spine--own' : `spine--tone-${paint.tone}`, book.set ? 'spine--set' : ''].filter(Boolean).join(' ');
  return (
    <div id={id} className={classes} role="option" aria-selected={selected} aria-label={book.label} data-index={index} style={style}>
      <span className="spine__book" style={{ backgroundColor: paint.colour ?? undefined }}>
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
      </span>
    </div>
  );
});
