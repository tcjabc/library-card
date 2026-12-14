import type { MouseEvent } from 'react';
import { BookRow } from '../../books/BookList';
import { CoverCard } from '../../books/CoverCard';
import { ReadState } from '../../books/ReadButton';
import type { ShelfPlace } from '../../books/shelf/CoverShelf';
import type { Book, Loan, Reader } from '../../data';
import { DueChip } from '../../library/DueChip';
import { fmt, strings } from '../../strings';

interface LoanCardProps {
  loan: Loan;
  book: Book | null;
  /** The active reader's reads of this book (the read button records for them). */
  readCount: number;
  /** A read of this book waits for a grown-up's check. */
  waiting?: boolean;
  today: string;
  /** Shown as an avatar on the cover ("My house"). */
  borrower?: Reader | null;
  /** Where it stands on the cover shelf (CoverShelf). */
  place: ShelfPlace;
  /** Opens the book's focus view (its read button, Renewed / Returned). */
  onOpen: (from: HTMLButtonElement) => void;
}

interface LoanRowProps extends Omit<LoanCardProps, 'onOpen' | 'place'> {
  busy: boolean;
  onRead: (click: MouseEvent<HTMLButtonElement>) => void;
  /** Renewed / Returned: only passed for the active reader's own current loans. */
  onRenew?: () => void;
  onReturn?: () => void;
}

/** The borrower's avatar (My house). */
function Borrower({ reader, small = false }: { reader: Reader; small?: boolean }) {
  return (
    <span className={small ? 'avatar avatar--sm' : 'avatar loan-card__borrower'} role="img" aria-label={fmt(strings.library.borrowedBy, { name: reader.display_name })}>
      {reader.avatar}
    </span>
  );
}

/**
 * One library book on the cover shelf: its cover, with the borrower's avatar (My house), its read
 * state and its due chip on it. A tap opens its focus view, where its buttons are.
 */
export function LoanCard({ loan, book, readCount, waiting = false, today, borrower, place, onOpen }: LoanCardProps) {
  const title = book?.title ?? strings.shelf.thisBook;
  const active = loan.returned_at === null;
  return (
    <CoverCard
      isbn={loan.isbn}
      title={title}
      coverUrl={book?.cover_url ?? null}
      count={readCount}
      waiting={waiting}
      className={`loan-card${active ? '' : ' loan-card--returned'}`}
      corner={borrower && <Borrower reader={borrower} />}
      cornerLabel={borrower ? fmt(strings.library.borrowedBy, { name: borrower.display_name }) : undefined}
      below={active && <DueChip due={loan.due_date} today={today} />}
      place={place}
      onOpen={onOpen}
    />
  );
}

/** The same library book as a List row: the due chip and (My house) the borrower after the read state. */
export function LoanRow({ loan, book, readCount, waiting = false, today, busy, borrower, onRead, onRenew, onReturn }: LoanRowProps) {
  const title = book?.title ?? strings.shelf.thisBook;
  const active = loan.returned_at === null;
  return (
    <BookRow
      isbn={loan.isbn}
      title={title}
      authors={book?.authors ?? []}
      coverUrl={book?.cover_url ?? null}
      count={readCount}
      waiting={waiting}
      busy={busy}
      onRead={onRead}
      returned={!active}
      info={
        <>
          {active && <DueChip due={loan.due_date} today={today} />}
          {borrower && <Borrower reader={borrower} small />}
        </>
      }
      actions={active ? <LoanIconActions busy={busy} onRenew={onRenew} onReturn={onReturn} /> : undefined}
    />
  );
}

/**
 * Renewed / Returned in a List row: two big icon buttons beside the read button. Someone else's
 * loan (My house) keeps the two spaces empty, so the read buttons line up down the list. One group,
 * so on a narrow row the two go under the read button together.
 */
function LoanIconActions({ busy, onRenew, onReturn }: { busy: boolean; onRenew?: () => void; onReturn?: () => void }) {
  const t = strings.library;
  return (
    <span className="book-row__icons">
      {!onRenew && <span className="book-row__icon-slot" aria-hidden="true" />}
      {!onReturn && <span className="book-row__icon-slot" aria-hidden="true" />}
      {onRenew && (
        <button type="button" className="btn book-row__icon" disabled={busy} aria-label={t.renewed} title={t.renewed} onClick={onRenew}>
          <span aria-hidden="true">🔄</span>
        </button>
      )}
      {onReturn && (
        <button type="button" className="btn book-row__icon" disabled={busy} aria-label={t.returned} title={t.returned} onClick={onReturn}>
          <span aria-hidden="true">✅</span>
        </button>
      )}
    </span>
  );
}

/** A library book's chips in its focus view: when it's due (while out), its read state, the borrower (My house). */
export function LoanFocusChips({ loan, today, readCount, waiting, borrower }: { loan: Loan; today: string; readCount: number; waiting: boolean; borrower: Reader | null }) {
  return (
    <>
      {loan.returned_at === null && <DueChip due={loan.due_date} today={today} />}
      <ReadState count={readCount} waiting={waiting} />
      {borrower && <Borrower reader={borrower} small />}
    </>
  );
}

/** Renewed / Returned in the book focus view: full-width kid buttons under "I read this!". */
export function LoanActions({ busy, onRenew, onReturn }: { busy: boolean; onRenew?: () => void; onReturn?: () => void }) {
  const t = strings.library;
  return (
    <>
      {onRenew && (
        <button type="button" className="btn" disabled={busy} onClick={onRenew}>
          <span aria-hidden="true">🔄</span> {t.renewed}
        </button>
      )}
      {onReturn && (
        <button type="button" className="btn" disabled={busy} onClick={onReturn}>
          <span aria-hidden="true">📥</span> {t.returned}
        </button>
      )}
    </>
  );
}
