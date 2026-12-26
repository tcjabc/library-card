import type { Book, DataStore, Id, Loan, Reader } from '../../data';

/** Library Books' data (LibraryBooks.tsx, and the spine shelf prototype): the household's loans, its readers, the books, the reader's read counts. */

export interface LibraryData {
  loans: Loan[];
  readers: Map<string, Reader>;
  books: Map<string, Book>;
  readCounts: Map<string, number>;
}

/** Everything Library Books shows. Takes ids, not the reader record, as loadShelf does (shelfData.ts says why). */
export async function loadLibrary(store: DataStore, householdId: Id, readerId: Id): Promise<LibraryData> {
  const [loans, readers, summaries] = await Promise.all([
    store.listLoans(householdId),
    store.listReaders(householdId),
    store.listReadSummaries(readerId),
  ]);
  const books = await store.getBooks([...new Set(loans.map((loan) => loan.isbn))]);
  return {
    loans,
    readers: new Map(readers.map((r) => [r.id, r])),
    books: new Map(books.map((b) => [b.isbn, b])),
    readCounts: new Map(summaries.map((s) => [s.isbn, s.count])),
  };
}

export const LIBRARY_TABLES = ['loans', 'books', 'covers', 'read_events', 'libraries', 'readers'] as const;
