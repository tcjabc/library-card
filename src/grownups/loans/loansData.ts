import { findStickerDuplicates, type Book, type DataStore, type DataTable, type Library, type Loan, type Reader } from '../../data';
import { strings } from '../../strings';
import { sortReturnedLoans } from '../helpers';

export const LOAN_TABLES: DataTable[] = ['loans', 'readers', 'libraries', 'books', 'covers'];

/** Every loan in the household and what a row needs to describe it (Home's "Due back" and Loans). */
export interface LoansData {
  active: Loan[];
  returned: Loan[];
  readers: Reader[];
  libraries: Library[];
  books: Map<string, Book>;
  duplicates: Map<string, string>;
}

export async function loadLoans(store: DataStore, householdId: string): Promise<LoansData> {
  const [all, readers, libraries] = await Promise.all([
    store.listLoans(householdId),
    store.listReaders(householdId),
    store.listLibraries(householdId),
  ]);
  const active = all.filter((loan) => loan.returned_at === null);
  const books = await store.getBooks([...new Set(all.map((l) => l.isbn))]);
  return {
    active,
    returned: sortReturnedLoans(all.filter((loan) => loan.returned_at !== null)),
    readers,
    libraries,
    books: new Map(books.map((b) => [b.isbn, b])),
    duplicates: findStickerDuplicates(active),
  };
}

/** The name of a loan's library. */
export function loanLibrary(data: LoansData | undefined, loan: Loan): string {
  return data?.libraries.find((lib) => lib.id === loan.library_id)?.name ?? loan.library_name ?? strings.grownups.loans.noLibrary;
}
