import { useCallback } from 'react';
import type { DataStore, Loan, Reader } from '../../data';
import { formatCalendarDate } from '../../lib/dates';
import { fmt, strings } from '../../strings';
import { useToast } from '../../ui/Toast';

type WithPending = (key: string, work: () => Promise<void>) => Promise<void>;

/**
 * A library book's Renewed and Returned (Library Books, and the spine shelf prototype), each with
 * a toast and Undo. `reader`: whose loans have the buttons; null: anyone's (the grown-ups' space). `withPending` is useReadAction's, so the book's buttons wait while it saves.
 */
export function useLoanActions(store: DataStore | null, reader: Reader | null, withPending: WithPending, titleOf: (loan: Loan) => string) {
  const t = strings.library;
  const toast = useToast();

  const renew = useCallback(
    (loan: Loan) => {
      if (!store) return;
      const previous = loan.due_date;
      void withPending(loan.isbn, async () => {
        const renewed = await store.renewLoan(loan.id);
        toast({
          message: fmt(t.renewedToast, { date: renewed.due_date ? formatCalendarDate(renewed.due_date) : '' }),
          action: { label: strings.shelf.undo, onAction: () => void withPending(loan.isbn, async () => void (await store.unrenewLoan(loan.id, previous))) },
        });
      });
    },
    [store, withPending, toast, t],
  );

  const giveBack = useCallback(
    (loan: Loan) => {
      if (!store) return;
      void withPending(loan.isbn, async () => {
        await store.returnLoan(loan.id);
        toast({
          message: fmt(t.returnedToast, { title: titleOf(loan) }),
          action: { label: strings.shelf.undo, onAction: () => void withPending(loan.isbn, async () => void (await store.unreturnLoan(loan.id))) },
        });
      });
    },
    [store, withPending, toast, titleOf, t],
  );

  /** Renewed / Returned on loans that are still out: the reader's own, or with no reader anyone's. */
  const loanButtons = (loan: Loan): { onRenew?: () => void; onReturn?: () => void } =>
    (!reader || loan.reader_id === reader.id) && loan.returned_at === null ? { onRenew: () => renew(loan), onReturn: () => giveBack(loan) } : {};

  return { renew, giveBack, loanButtons };
}
