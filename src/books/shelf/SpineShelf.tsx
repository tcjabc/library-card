import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cssLength } from '../../staircase/canvasHelpers';
import { BookFocusInfo } from '../../ui/BookFocus';
import { largerCoverUrl } from '../bookFocus';
import { preloadCovers } from './coverPreload';
import { ShelfCover } from './ShelfCover';
import { DEFAULT_ASPECT, type Box } from './shelfLayout';
import { coverPlace, keptIndex, neighboursNearestFirst } from './spineLayout';
import { SpineRow, type SpineBook } from './SpineRow';
import './spineShelf.css';

/** A book on the spine shelf, with what its panel shows (as the focus view's). */
export interface SpineShelfBook extends SpineBook {
  authors: readonly string[];
}

/** Panel above the row, or (in the landscape band) a column left of it. */
export type SpineLayout = 'top' | 'side';

interface SpineShelfProps {
  books: readonly SpineShelfBook[];
  /** The selected book's chips and buttons (the focus view's: "I read this!", Renewed / Returned, a set's "See the books"). */
  focusParts: (book: SpineShelfBook) => { chips: ReactNode; actions: ReactNode };
  layout: SpineLayout;
  falloff: boolean;
  label: string;
}

/**
 * The spine shelf (prototype, #/dev/shelf; docs/layout.md): one row of spines on a plank along the
 * bottom (SpineRow), and above it the book in the middle as the focus view shows it, its cover
 * big, its title, chips and buttons, changing as the row settles on a book. In the landscape band
 * the panel can stand in a column left of the row instead. The cover shows at once like the
 * shelf's (the cover's own colour, then the cached -M copy, then the sharper -L one faded in), and
 * the covers either side of the selected book are fetched ahead, nearest first. A live region
 * says the new book's title.
 */
export function SpineShelf({ books, focusParts, layout, falloff, label }: SpineShelfProps) {
  const [chosen, setChosen] = useState<{ key: string | null; index: number }>({ key: books[0]?.key ?? null, index: 0 });
  const [announce, setAnnounce] = useState('');
  const keys = books.map((b) => b.key);
  // The same book when it's still there (a read, a filter), else the one now in its place (a book returned).
  const selected = keptIndex(keys, chosen.key, chosen.index);
  const book = selected >= 0 ? books[selected] : null;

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

  const parts = book ? focusParts(book) : null;
  return (
    <div className={`spine-shelf spine-shelf--${layout}`}>
      {book && parts && (
        <section className="spine-focus" aria-label={book.title}>
          <FocusCover key={book.key} book={book} />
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
        onSelect={(index) => {
          setChosen({ key: books[index]?.key ?? null, index });
          setAnnounce(books[index]?.label ?? '');
        }}
      />
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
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
