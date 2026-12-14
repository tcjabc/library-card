import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cssLength } from '../../staircase/canvasHelpers';
import { BookFocus, BookFocusInfo } from '../../ui/BookFocus';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { largerCoverUrl } from '../bookFocus';
import { bookDepth, expandedPose, eyePoint, fitPulled, inRowPose, pivotAt, pulledPose, type BookGeometry, type FlatRise, type Rect } from './book3d';
import { knownAspect, readBookTokens, readSettleMs, type BookTokens } from './book3dTokens';
import { preloadCovers } from './coverPreload';
import { ShelfCover } from './ShelfCover';
import { Book3D, BookStage } from './SpineBook3D';
import { DEFAULT_ASPECT, type Box } from './shelfLayout';
import { coverPlace, keptIndex, neighboursNearestFirst } from './spineLayout';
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

interface SpineShelfProps {
  books: readonly SpineShelfBook[];
  /** The selected book's chips and buttons (the focus view's: "I read this!", Renewed / Returned, a set's "See the books"). */
  focusParts: (book: SpineShelfBook) => { chips: ReactNode; actions: ReactNode };
  layout: SpineLayout;
  look: SpineLook;
  falloff: boolean;
  label: string;
}

/** The book out of the row: which, where, and how far out. */
interface Pulled {
  key: string;
  index: number;
  geometry: BookGeometry;
  flat: FlatRise;
  tokens: BookTokens;
  /** The row's scroll position when it came out (the layer follows the row from there). */
  scrollLeft: number;
  /** The row's top on screen: the book comes out no taller than that. */
  roomTop: number;
  /** In the row (its first frame, and on the way back), or out. */
  out: boolean;
  /** On its way back into the row, fading. */
  leaving: boolean;
  /** Moving to its next pose over this long (ms). */
  durationMs: number;
}

/** The focus view opened from the 3D book. */
interface Focus {
  key: string;
  /** Where the focus view's cover is (the book flies there), once measured. */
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

/**
 * The spine shelf (prototype, #/dev/shelf; docs/layout.md): one row of spines on a plank along the
 * bottom (SpineRow), and the book in the middle shown by the row.
 *
 * The panel look: above the row (or in the landscape band, a column left of it) the book as the
 * focus view shows it, its cover big, its title, chips and buttons, changing as the row settles
 * on a book. The cover shows at once like the shelf's (its colour, then the cached -M copy, then
 * the sharper -L one faded in).
 *
 * The book look: no cover beside the row. Once the row is at rest the selected book comes out of
 * it as a 3D book (SpineBook3D, book3d.ts), turned so its cover shows; the title, chips and
 * buttons stand in a slim column (above the row upright). When the row moves the book goes back,
 * fading as it goes, and the flat spine takes over; during a fling only the flat rise shows. A
 * tap on the book (or Enter on the row) opens the focus view: the book flies there, turning
 * square to the screen and growing to the view's cover, and the details fade in beside or under
 * it; closing it (✕, Back, Escape, a swipe down, a tap outside) plays it backwards. Reduced
 * motion: no 3D book; a tap on the selected spine opens the focus view, which fades in.
 *
 * The covers either side of the selected book are fetched ahead, nearest first. A live region
 * says the new book's title.
 */
export function SpineShelf({ books, focusParts, layout, look, falloff, label }: SpineShelfProps) {
  const [chosen, setChosen] = useState<{ key: string | null; index: number }>({ key: books[0]?.key ?? null, index: 0 });
  const [announce, setAnnounce] = useState('');
  const keys = books.map((b) => b.key);
  // The same book when it's still there (a read, a filter), else the one now in its place (a book returned).
  const selected = keptIndex(keys, chosen.key, chosen.index);
  const book = selected >= 0 ? books[selected] : null;
  const reduced = useReducedMotion();
  const solid = look === 'book' && !reduced;
  const row = useRef<SpineRowHandle | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const [palette] = useState(readPalette);
  const [pulled, setPulled] = useState<Pulled | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  /** A plain focus view (reduced motion: no 3D book): the book's key, and the row to focus again. */
  const [plain, setPlain] = useState<{ key: string; from: HTMLElement | null } | null>(null);
  // The 3D book switched off (the panel look, reduced motion) or on again: nothing out of the row.
  const [wasSolid, setWasSolid] = useState(solid);
  if (wasSolid !== solid) {
    setWasSolid(solid);
    setPulled(null);
    setFocus(null);
  }
  const timers = useRef<{ pull?: ReturnType<typeof setTimeout>; leave?: ReturnType<typeof setTimeout>; focus?: ReturnType<typeof setTimeout> }>({});
  /** When the selection last changed (the flat rise eases in over --duration-spine-settle without the falloff). */
  const selectedAt = useRef(0);
  const live = useRef({ books, pulled, focus, solid, falloff });
  useLayoutEffect(() => {
    live.current = { books, pulled, focus, solid, falloff };
  });

  // Fetch the neighbours' covers ahead, nearest first, then the sharper copies of the next ones each side.
  useEffect(() => {
    if (selected < 0) return;
    const near = neighboursNearestFirst(selected, books.length);
    const urls = near.map((i) => books[i].coverUrl).filter((u): u is string => !!u);
    const sharp = near
      .slice(0, 2)
      .map((i) => largerCoverUrl(books[i].coverUrl))
      .filter((u): u is string => !!u);
    preloadCovers([...urls, ...sharp]);
  }, [selected, books]);

  useEffect(() => {
    const all = timers.current;
    return () => {
      clearTimeout(all.pull);
      clearTimeout(all.leave);
      clearTimeout(all.focus);
    };
  }, []);

  /** Where book `index` stands in the row now, and its 3D book's size and pivot. */
  const measureBook = useCallback((index: number, aspect?: number): Omit<Pulled, 'out' | 'leaving' | 'durationMs'> | null => {
    const handle = row.current;
    const b = live.current.books[index];
    const box = handle?.spineBox(index);
    if (!handle || !b || !box || box.width === 0) return null;
    const tokens = readBookTokens();
    const geometry: BookGeometry = {
      left: box.left,
      top: box.top,
      width: box.width,
      height: box.height,
      depth: bookDepth(box.height, aspect ?? knownAspect(b.coverUrl)),
      pivot: pivotAt(box.width, tokens.pivot),
    };
    return { key: b.key, index, geometry, flat: handle.rise(), tokens, scrollLeft: handle.scrollLeft(), roomTop: handle.listbox()?.getBoundingClientRect().top ?? 0 };
  }, []);

  /** Book `index` out of the row: first exactly where its flat spine is (which hides), then out. */
  const pullOut = useCallback(
    (index: number) => {
      const m = measureBook(index);
      if (!m) return;
      clearTimeout(timers.current.leave);
      setPulled({ ...m, out: false, leaving: false, durationMs: 0 });
    },
    [measureBook],
  );

  // The frame after it stands in for the flat spine, the book comes out.
  useEffect(() => {
    if (!pulled || pulled.out || pulled.leaving) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setPulled((p) => (p && p.key === pulled.key && !p.out && !p.leaving ? { ...p, out: true, durationMs: p.tokens.pullMs } : p));
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [pulled]);

  const onRest = useCallback(
    (index: number) => {
      const { solid: on, focus: opened, pulled: now, falloff: fall, books: all } = live.current;
      if (!on || opened) return;
      if (now && !now.leaving && now.index === index && now.key === all[index]?.key) return;
      clearTimeout(timers.current.pull);
      // Without the falloff the flat spine's rise eases in after the selection: come out once it has.
      const settle = fall ? 0 : Math.max(0, readSettleMs() - (performance.now() - selectedAt.current));
      timers.current.pull = setTimeout(() => pullOut(index), settle);
    },
    [pullOut],
  );

  const onMove = useCallback(() => {
    clearTimeout(timers.current.pull);
    const now = live.current.pulled;
    if (!now || now.leaving) return;
    // Back into the row, fading as it goes (the flat spine shows again under it), then gone.
    setPulled({ ...now, out: false, leaving: true, durationMs: now.tokens.fadeMs });
    clearTimeout(timers.current.leave);
    timers.current.leave = setTimeout(() => setPulled((p) => (p && p.leaving ? null : p)), now.tokens.fadeMs);
  }, []);

  // A book just out: its layer where the row is now (not where the last one was left).
  useLayoutEffect(() => {
    if (track.current) track.current.style.transform = '';
  }, [pulled?.key, pulled?.scrollLeft]);

  const onTrack = useCallback((scrollLeft: number) => {
    const now = live.current.pulled;
    const el = track.current;
    if (!now || !el) return;
    el.style.transform = `translate3d(${(now.scrollLeft - scrollLeft).toFixed(1)}px, 0px, 0px)`;
  }, []);

  // A new size or a turn: the book where its spine now is, out at once.
  useEffect(() => {
    if (!solid) return;
    const again = () => {
      const now = live.current.pulled;
      if (!now || now.leaving) return;
      const m = measureBook(now.index);
      if (m) setPulled({ ...m, out: now.out, leaving: false, durationMs: 0 });
    };
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [solid, measureBook]);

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
      if (live.current.focus) return;
      clearTimeout(timers.current.pull);
      const now = live.current.pulled;
      if (!now || now.key !== b.key || now.leaving) {
        const m = measureBook(index);
        if (!m) return;
        setPulled({ ...m, out: true, leaving: false, durationMs: 0 });
      }
      setFocus({ key: b.key, target: null, expanded: false, shown: false, swapped: false, closing: false, instant: false, from });
    },
    [measureBook],
  );

  const close = useCallback(() => {
    const f = live.current.focus;
    const p = live.current.pulled;
    if (!f || f.closing) return;
    clearTimeout(timers.current.focus);
    if (!f.expanded || !p) {
      setFocus(null);
      return;
    }
    // The details fade and the 3D book takes over from the cover (where it is now: a swipe down moves
    // it), then it flies back out of the row.
    const cover = document.querySelector('.spine-focus__slot .shelf-cover')?.getBoundingClientRect();
    const target = cover && cover.width > 0 ? { left: cover.left, top: cover.top, width: cover.width, height: cover.height } : f.target;
    setFocus({ ...f, target, closing: true, shown: false, swapped: false, instant: true });
    timers.current.focus = setTimeout(() => {
      setFocus((x) => (x && x.closing ? { ...x, expanded: false, instant: false } : x));
      // Gone when it is back out of the row (and in any case once the flight's time is up).
      timers.current.focus = setTimeout(() => setFocus((x) => (x && x.closing ? null : x)), p.tokens.expandMs + 120);
    }, p.tokens.fadeMs);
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
    const p = live.current.pulled;
    if (!f || !p) return;
    if (f.closing && !f.expanded) {
      setFocus(null);
      return;
    }
    if (!f.closing && f.expanded && !f.shown) {
      setFocus({ ...f, shown: true });
      clearTimeout(timers.current.focus);
      timers.current.focus = setTimeout(() => setFocus((x) => (x && x.shown && !x.closing ? { ...x, swapped: true } : x)), p.tokens.fadeMs);
    }
  }, []);

  const expandMs = pulled?.tokens.expandMs ?? 0;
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

  const parts = book ? focusParts(book) : null;
  const pulledBook = pulled ? books.find((b) => b.key === pulled.key) : undefined;
  const focusBook = focus ? books.find((b) => b.key === focus.key) : undefined;
  const plainBook = plain ? books.find((b) => b.key === plain.key) : undefined;
  const away = pulled && !pulled.leaving && !reduced ? (books[pulled.index]?.key === pulled.key ? pulled.index : -1) : -1;
  const eye = pulled ? eyePoint(pulled.geometry, pulled.flat, pulled.tokens.eye) : { x: 0, y: 0 };
  const outPose = pulled ? fitPulled(pulledPose(pulled.geometry, pulled.flat, pulled.tokens), pulled.geometry, pulled.flat, eye, pulled.tokens.perspective, pulled.roomTop) : null;
  const pose = pulled ? (pulled.out ? outPose : inRowPose(pulled.geometry, pulled.flat)) : null;

  return (
    <div className={`spine-shelf spine-shelf--${layout} spine-shelf--${look}`}>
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
        onMove={solid ? onMove : undefined}
        onRest={solid ? onRest : undefined}
        onTrack={solid ? onTrack : undefined}
        onOpen={look === 'book' ? open : undefined}
      />
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
      {solid && pulled && pulledBook && pose && (
        <BookStage eye={eye} perspective={pulled.tokens.perspective} trackRef={track} className={pulled.leaving ? 'book3d-stage--leaving' : ''}>
          <Book3D
            book={pulledBook}
            palette={palette}
            geometry={pulled.geometry}
            pose={pose}
            durationMs={pulled.durationMs}
            hidden={!!focus}
            onTap={pulled.leaving ? undefined : () => open(pulled.index)}
            onAspect={(aspect) => {
              const depth = bookDepth(pulled.geometry.height, aspect);
              if (Math.abs(depth - pulled.geometry.depth) > 0.5) setPulled((p) => (p && p.key === pulled.key ? { ...p, geometry: { ...p.geometry, depth } } : p));
            }}
          />
        </BookStage>
      )}
      {solid && focus && focusBook && pulled && pulledBook && (
        <FocusView
          book={focusBook}
          parts={focusParts(focusBook)}
          from={focus.from}
          onClose={close}
          className={`book-focus--book${focus.expanded && !focus.closing ? ' book-focus--dim' : ''}${focus.shown ? ' book-focus--shown' : ''}`}
          cardStyle={{ '--cover-aspect': (pulled.geometry.depth / pulled.geometry.height).toFixed(4) } as CSSProperties}
          cover={<CoverSlot book={focusBook} hidden={!focus.swapped} onBox={(target) => setFocus((f) => (f && !f.closing ? { ...f, target } : f))} />}
          stage={
            <BookStage eye={eye} perspective={pulled.tokens.perspective} className="book3d-stage--dialog">
              <Book3D
                book={pulledBook}
                palette={palette}
                geometry={pulled.geometry}
                pose={focus.expanded && focus.target ? expandedPose(pulled.geometry, focus.target) : (outPose ?? inRowPose(pulled.geometry, pulled.flat))}
                durationMs={focus.target && !focus.instant ? pulled.tokens.expandMs : 0}
                hidden={focus.swapped}
                onDone={onFocusBookDone}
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
