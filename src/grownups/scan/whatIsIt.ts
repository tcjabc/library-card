import type { Loan } from '../../data';

/**
 * What the grown-ups' Scan button offers first for a book: a library book that's out comes back (or
 * is renewed); a book on the shelf is just that; anything else is new, to add or to borrow.
 */
export type BookIs = 'out' | 'home' | 'new';

export function whatIsIt({ loans, inHome }: { loans: readonly Pick<Loan, 'returned_at'>[]; inHome: boolean }): BookIs {
  if (loans.some((loan) => loan.returned_at === null)) return 'out';
  return inHome ? 'home' : 'new';
}

/** Who a loan starts for: whoever was picked last in this sheet, the signed-in grown-up, or the only reader. */
export function defaultBorrower(readerIds: readonly string[], picked: string | null, me: string | null): string | null {
  for (const id of [picked, me]) if (id && readerIds.includes(id)) return id;
  return readerIds.length === 1 ? readerIds[0] : null;
}
