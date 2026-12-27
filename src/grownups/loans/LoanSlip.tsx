import { useState, type ReactNode } from 'react';
import type { Loan } from '../../data';
import { dueStatus } from '../../library/due';
import { DueStamp } from '../../library/DueStamp';
import { fmt, strings } from '../../strings';
import { BookCover } from '../../ui/BookCover';
import { Icon } from '../../ui/Icon';
import { MoreMenu, type MoreMenuItem } from '../../ui/MoreMenu';
import { loanLibrary, type LoansData } from './loansData';

interface LoanSlipProps {
  data: LoansData;
  loans: Loan[];
  today: string;
  /** Books being saved: their buttons wait. */
  busy: ReadonlySet<string>;
  onRenew: (loan: Loan) => void;
  onReturn: (loan: Loan) => void;
  /** The buttons on every line, not only on overdue ones and the one tapped (Loans). */
  alwaysOpen?: boolean;
  /** A button of its own beside Renewed and Returned. */
  extra?: (loan: Loan) => ReactNode;
  /** What else a line can do, in its ⋯ (Loans). */
  more?: (loan: Loan) => MoreMenuItem[];
}

/**
 * Library books out, as the slip in the back of a library book: the title, who has it, and the date
 * it's due, stamped. An overdue line shows Renewed and Returned; tap any other line for its own.
 */
export function LoanSlip({ data, loans, today, busy, onRenew, onReturn, alwaysOpen = false, extra, more }: LoanSlipProps) {
  const t = strings.grownups.loans;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="slip">
      <p className="slip__head" aria-hidden="true">
        <span>{t.slipTitle}</span>
        <span>{t.slipDue}</span>
      </p>
      <ul className="slip__list">
        {loans.map((loan) => {
          const book = data.books.get(loan.isbn);
          const title = book?.title ?? loan.isbn;
          const reader = data.readers.find((r) => r.id === loan.reader_id);
          const fixed = alwaysOpen || dueStatus(loan.due_date, today) === 'overdue';
          const shown = fixed || open === loan.id;
          const line = (
            <>
              <span className="slip__cover">
                <BookCover title={title} coverUrl={book?.cover_url ?? null} seed={loan.isbn} fit="row" />
              </span>
              <span className="slip__text">
                <span className="slip__title">{title}</span>
                <span className="slip__who">
                  <span aria-hidden="true">{reader?.avatar}</span> {reader?.display_name ?? '?'} · {loanLibrary(data, loan)}
                  {alwaysOpen && loan.sticker_barcode && ` · ${fmt(t.sticker, { sticker: loan.sticker_barcode })}`}
                  {alwaysOpen && loan.renew_count > 0 && ` · ${fmt(t.renewals, { count: loan.renew_count })}`}
                </span>
                {alwaysOpen && data.duplicates.get(loan.id) && <span className="due-chip due-chip--overdue">{t.duplicate}</span>}
              </span>
              <DueStamp due={loan.due_date} today={today} />
            </>
          );
          return (
            <li key={loan.id} className="slip__item">
              <div className="slip__row">
                {fixed ? (
                  <div className="slip__line">{line}</div>
                ) : (
                  <button type="button" className="slip__line" aria-expanded={shown} onClick={() => setOpen(shown ? null : loan.id)}>
                    {line}
                  </button>
                )}
                {more && <MoreMenu label={fmt(strings.grownups.moreFor, { name: title })} items={more(loan)} />}
              </div>
              {shown && (
                <div className="row slip__actions">
                  <button type="button" className="btn btn--small" disabled={busy.has(loan.isbn)} aria-label={fmt(t.renewLabel, { title })} onClick={() => onRenew(loan)}>
                    <Icon name="renew" /> {strings.library.renewed}
                  </button>
                  <button type="button" className="btn btn--small" disabled={busy.has(loan.isbn)} aria-label={fmt(t.returnLabel, { title })} onClick={() => onReturn(loan)}>
                    <Icon name="returned" /> {strings.library.returned}
                  </button>
                  {extra?.(loan)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
