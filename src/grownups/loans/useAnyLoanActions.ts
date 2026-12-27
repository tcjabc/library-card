import { useCallback, useState } from 'react';
import type { DataStore, Loan } from '../../data';
import { useLoanActions } from '../../screens/library/useLoanActions';
import { strings } from '../../strings';
import { useToast } from '../../ui/Toast';

/** Renewed and Returned on anyone's loan, for the grown-ups' space (1.67.0): the same toasts and Undo as Library Books. */
export function useAnyLoanActions(store: DataStore, titleOf: (loan: Loan) => string) {
  const toast = useToast();
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const withPending = useCallback(
    async (key: string, work: () => Promise<void>) => {
      setBusy((was) => new Set(was).add(key));
      try {
        await work();
      } catch (error) {
        console.error('[loans] change failed', error);
        toast({ message: strings.grownups.loans.changeFailed });
      } finally {
        setBusy((was) => new Set([...was].filter((k) => k !== key)));
      }
    },
    [toast],
  );
  return { ...useLoanActions(store, null, withPending, titleOf), busy };
}
