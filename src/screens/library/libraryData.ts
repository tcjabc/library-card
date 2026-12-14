import type { Book, DataStore, Loan, Reader } from '../../data';

/** Library Books' data (LibraryBooks.tsx, and the spine shelf prototype): the household's loans, its readers, the books, the reader's read counts. */

export interface LibraryData {
  loans: Loan[];
  readers: Map<string, Reader>;
  books: Map<string, Book>;
  readCounts: Map<string, number>;
}

export async function loadLibrary(store: DataStore, reader: Reader): Promise<LibraryData> {
  const [loans, readers, summaries] = await Promise.all([
    store.listLoans(reader.household_id),
    store.listReaders(reader.household_id),
    store.listReadSummaries(reader.id),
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
