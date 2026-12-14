import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BookFocusInfo } from '../../ui/BookFocus';
import { largerCoverUrl } from '../bookFocus';
import { preloadCovers } from './coverPreload';
import { ShelfCover } from './ShelfCover';
import type { Box } from './shelfLayout';
import { keptIndex, neighboursNearestFirst } from './spineLayout';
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

/** The selected book's cover in the panel: standing on the bottom of its area, as big as the area allows at its own shape. */
function FocusCover({ book }: { book: SpineShelfBook }) {
  const area = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Box>({ width: 0, height: 0 });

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
        <ShelfCover title={book.title} coverUrl={book.coverUrl} seed={book.seed} room={room} eager largeUrl={largerCoverUrl(book.coverUrl)} />
      )}
    </div>
  );
}
