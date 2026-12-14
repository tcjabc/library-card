import type { ReactNode } from 'react';
import { BookCover } from '../ui/BookCover';
import { ReadState } from './ReadButton';
import { readStateText } from './readFlow';

interface CoverCardProps {
  isbn: string;
  title: string;
  coverUrl: string | null;
  /** The active reader's confirmed reads. */
  count: number;
  /** A read of this book waits for a grown-up's check. */
  waiting: boolean;
  /** On the cover's top corner: a library book's borrower (My house). */
  corner?: ReactNode;
  /** Said after the title and read state, for what `corner` shows (who borrowed it). */
  cornerLabel?: string;
  /** Under the cover: a library book's due chip. */
  below?: ReactNode;
  /** More classes for the card (a loan's). */
  className?: string;
  /** Opens the book's focus view; `from` gets focus back when it closes. */
  onOpen: (from: HTMLButtonElement) => void;
}

/**
 * One book in the Covers view (My Bookshelf, Library Books): the whole cover with its read state,
 * as one button that opens the book focus view, where its buttons are (src/ui/BookFocus.tsx).
 */
export function CoverCard({ isbn, title, coverUrl, count, waiting, corner, cornerLabel, below, className = '', onOpen }: CoverCardProps) {
  const label = [title, readStateText(count, waiting), cornerLabel].filter(Boolean).join(', ');
  return (
    <li className={`shelf-book cover-card${count ? ' shelf-book--read' : ''}${className ? ` ${className}` : ''}`}>
      <button type="button" className="cover-card__open" aria-haspopup="dialog" aria-label={label} onClick={(event) => onOpen(event.currentTarget)}>
        <span className="shelf-book__cover">
          <BookCover title={title} coverUrl={coverUrl} seed={isbn} fit="whole" />
          {corner}
          {(count > 0 || waiting) && (
            <span className="cover-card__state">
              <ReadState count={count} waiting={waiting} />
            </span>
          )}
        </span>
      </button>
      {below}
    </li>
  );
}
