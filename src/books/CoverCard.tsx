import type { ReactNode } from 'react';
import { ReadState } from './ReadButton';
import { readStateText } from './readFlow';
import type { ShelfPlace } from './shelf/CoverShelf';
import { ShelfCover } from './shelf/ShelfCover';

interface CoverCardProps {
  isbn: string;
  title: string;
  coverUrl: string | null;
  /** The active reader's confirmed reads. */
  count: number;
  /** A read of this book waits for a grown-up's check. */
  waiting: boolean;
  /** Where it stands on the shelf (CoverShelf). */
  place: ShelfPlace;
  /** On the cover's top corner: a library book's borrower (My house). */
  corner?: ReactNode;
  /** Said after the title and read state, for what `corner` shows (who borrowed it). */
  cornerLabel?: string;
  /** Along the cover's bottom: a library book's due chip. */
  below?: ReactNode;
  /** More classes for the card (a returned loan's). */
  className?: string;
  /** Opens the book's focus view; `from` gets focus back when it closes. */
  onOpen: (from: HTMLButtonElement) => void;
}

/**
 * One book on the cover shelf (My Bookshelf, Library Books): its cover, standing on the plank,
 * with its read state (and a loan's borrower and due chip) on it, as one button that opens the
 * book focus view, where its buttons are (src/ui/BookFocus.tsx). The title shows there; here it is
 * the button's name (and on a cover-less book's card).
 */
export function CoverCard({ isbn, title, coverUrl, count, waiting, place, corner, cornerLabel, below, className = '', onOpen }: CoverCardProps) {
  const label = [title, readStateText(count, waiting), cornerLabel].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      className={`cover-card${className ? ` ${className}` : ''}`}
      aria-haspopup="dialog"
      aria-label={label}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      <ShelfCover title={title} coverUrl={coverUrl} seed={isbn} room={place.room} eager={place.eager}>
        {corner}
        {(count > 0 || waiting) && (
          <span className="cover-card__state">
            <ReadState count={count} waiting={waiting} />
          </span>
        )}
        {below && <span className="cover-card__below">{below}</span>}
      </ShelfCover>
    </button>
  );
}
