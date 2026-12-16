import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cssLength } from '../../staircase/canvasHelpers';
import { BookFocus, BookFocusInfo } from '../../ui/BookFocus';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { largerCoverUrl } from '../bookFocus';
import { eyeOf, flightExpanded, flightFromRow, flightInnerTransform, flightOuterTransform, footOrigin, type BookBox, type Flight, type Rect, type ShelfView } from './book3d';
import { readBookTokens, type BookTokens } from './book3dTokens';
import { preloadCovers } from './coverPreload';
import { RowBooks, type RowBooksHandle } from './RowBooks';
import { ShelfCover } from './ShelfCover';
import { followSpines } from './followSpines';
import { Book3D, BookStage, type Part } from './SpineBook3D';
import { DEFAULT_ASPECT, type Box } from './shelfLayout';
import { coverPlace, keptIndex, neighboursNearestFirst, PRELOAD_PAST_WINDOW, WINDOW_REACH } from './spineLayout';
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
  /** The developer bar's Neighbours: the preload window, how many books' covers each side are fetched ahead (null: the token's, --spine-window). */
  neighbours?: number | null;
  /** The developer bar's Variation: each book a little different along the row (on by default). */
  variation?: boolean;
  /** The developer bar's Books: Real 3D (an experiment, off by default): every book on screen a real 3D box. */
  real?: boolean;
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

const NO_PART: Part = { transform: 'none', origin: '0px 0px 0px', transition: 'none' };
const glide = (ms: number, delay = 0) => `transform ${Math.round(ms)}ms var(--ease-glide) ${Math.round(delay)}ms`;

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
 * so the front covers face the reader a little) and there is no cover beside it. At rest the
 * selected book, and only it, is out of the row as a 3D book (RowBooks, SpineBook3D, book3d.ts):
 * slid straight out towards the reader, then tipped, its top towards the reader. As the row moves
 * the books either side of the middle come out as far as their place says, a frame at a time
 * (spineLayout.ts pullWeight, the gap's own curve): every other book is its flat spine. The
 * title, chips and buttons stand in a slim column (above the row upright). A tap on the book (or
 * Enter on the row) opens the focus view: the book flies there, moving first, then turning square
 * to the screen and growing to the view's cover, and the details fade in beside or under it;
 * closing it (✕, Back, Escape, a swipe down, a tap outside) plays it backwards. A tap on another
 * spine selects it (the next tap opens it). Reduced motion: a flat row, no 3D book; a tap on the
 * selected spine opens the focus view, which fades in.
 *
 * The preload window: the covers of --spine-window books each side of the selected one (the
 * developer bar's Neighbours), and PRELOAD_PAST_WINDOW more, are fetched ahead, nearest first,
 * then the selected book's sharper copy (only it shows one); nothing keeps them once fetched.
 * A live region says the new book's title.
 */
export function SpineShelf({ books, focusParts, layout, look, angle, pull, falloff, farFade = true, label, active = true, onParked, onSelected, onUpDown, neighbours = null, variation = true, real = false }: SpineShelfProps) {
  const [chosen, setChosen] = useState<{ key: string | null; index: number }>({ key: books[0]?.key ?? null, index: 0 });
  const [announce, setAnnounce] = useState('');
  const keys = books.map((b) => b.key);
  // The same book when it's still there (a read, a filter), else the one now in its place (a book returned).
  const selected = keptIndex(keys, chosen.key, chosen.index);
  const book = selected >= 0 ? books[selected] : null;
  const reduced = useReducedMotion();
  const solid = look === 'book' && !reduced;
  const row = useRef<SpineRowHandle | null>(null);
  const rowBooks = useRef<RowBooksHandle | null>(null);
  const [palette] = useState(readPalette);
  const [focus, setFocus] = useState<Focus | null>(null);
  /** A plain focus view (reduced motion: no 3D book): the book's key, and the row to focus again. */
  const [plain, setPlain] = useState<{ key: string; from: HTMLElement | null } | null>(null);
  /** The preload window's size from the token, unless the developer bar picked one. */
  const [tokenWindow] = useState(() => Math.max(0, Math.min(WINDOW_REACH, Math.round(readBookTokens().window))));
  const [realBuffer] = useState(() => Math.max(0, Math.round(readBookTokens().realBuffer)));
  const size = neighbours ?? tokenWindow;
  // The 3D book switched off (the panel look, reduced motion) or on again, or another angle, way out
  // or rise: the row's 3D books start again (RowBooks is keyed on it) and come out the new way.
  const shape = `${solid}|${angle}|${pull}|${variation}|${falloff}|${real}`;
  const [wasShape, setWasShape] = useState(shape);
  if (wasShape !== shape) {
    setWasShape(shape);
    setFocus(null);
  }
  const timers = useRef<{ focus?: ReturnType<typeof setTimeout> }>({});
  const live = useRef({ books, focus, solid, selected, onParked, onSelected });
  useLayoutEffect(() => {
    live.current = { books, focus, solid, selected, onParked, onSelected };
  });

  // Fetch the covers ahead, nearest first, over the preload window and past it, then the selected book's sharper copy.
  useEffect(() => {
    if (selected < 0) return;
    const near = neighboursNearestFirst(selected, books.length, size + PRELOAD_PAST_WINDOW);
    const urls = near.map((i) => books[i].coverUrl).filter((u): u is string => !!u);
    const sharp = largerCoverUrl(books[selected].coverUrl);
    preloadCovers(sharp ? [...urls, sharp] : urls);
  }, [selected, books, size]);

  useEffect(() => {
    const all = timers.current;
    return () => clearTimeout(all.focus);
  }, []);

  // The two-tier shelf: out of view, the book goes back into the row (saying how long that takes);
  // in view again it comes out (RowBooks, once the rows' glide has settled).
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current === active) return;
    wasActive.current = active;
    if (active) return;
    const ms = live.current.solid ? (rowBooks.current?.park() ?? 0) : 0;
    live.current.onParked?.(ms);
  }, [active]);

  const onLift = useCallback(() => {
    followSpines(row.current?.row() ?? null);
    rowBooks.current?.lift();
  }, []);
  const onTrack = useCallback((scrollLeft: number) => rowBooks.current?.track(scrollLeft), []);
  const onMove = useCallback(() => rowBooks.current?.move(), []);
  const onRest = useCallback((index: number) => {
    if (!live.current.focus) rowBooks.current?.rest(index);
  }, []);

  /** Open the focus view on book `index` (the 3D book, a tap on the selected spine, Enter). */
  const open = useCallback((index: number) => {
    const b = live.current.books[index];
    if (!b) return;
    const from = row.current?.listbox() ?? null;
    if (!live.current.solid) {
      setPlain({ key: b.key, from });
      return;
    }
    const el = row.current?.row();
    if (live.current.focus || !el) return;
    // All the way out at once where it isn't yet, measured where it stands now.
    const now = rowBooks.current?.outNow(index);
    if (!now) return;
    const r = el.getBoundingClientRect();
    setFocus({
      key: b.key,
      frame: { left: r.left, top: r.top, width: r.width, height: r.height },
      view: now.view,
      box: now.box,
      // Where the row's book is: set back as its flat book is.
      start: flightFromRow(now.view, now.box, { ...now.out, z: now.out.z - now.back }),
      tokens: now.tokens,
      target: null,
      expanded: false,
      shown: false,
      swapped: false,
      closing: false,
      instant: false,
      from,
    });
  }, []);

  // The 3D book takes no touch (a swipe or a fling that starts on it moves the row), so a tap is the
  // row's: where it lands on the selected book all the way out (its faces hit-tested for that
  // moment) it opens it, instead of gliding to the spine under it.
  useEffect(() => {
    const el = row.current?.row();
    if (!solid || !el) return;
    const onClick = (event: MouseEvent) => {
      if (live.current.focus) return;
      const out = [...el.querySelectorAll<HTMLElement>('.book3d[data-tappable]')];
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
      data-window={size}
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
        books3d={
          solid && (
            <RowBooks
              key={shape}
              row={row}
              books={books}
              palette={palette}
              selected={selected}
              pull={pull}
              falloff={falloff}
              active={active}
              hiddenKey={focus ? focus.key : null}
              fixed={neighbours !== null}
              real={real ? realBuffer : 0}
              handle={rowBooks}
            />
          )
        }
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
