import type { Book, DataStore, DataTable } from '../../data';
import { loadLoans, type LoansData } from '../loans/loansData';
import { loadReaders, type ReaderRow } from '../readerProgress';

export const HOME_TABLES: DataTable[] = ['readers', 'read_events', 'reader_journeys', 'custom_journeys', 'loans', 'libraries', 'home_items', 'books', 'covers'];

/** Covers in "New on the shelf". */
const NEW_BOOKS = 8;
/** Lines on Home's slip; the rest are in Loans. */
export const SLIP_LINES = 5;

export interface HomeData {
  readers: ReaderRow[];
  loans: LoansData;
  /** Children with reads waiting, and the first few books. */
  toCheck: { count: number; perReader: { name: string; count: number }[]; books: Book[] };
  newest: Book[];
  homeCount: number;
}

export async function loadHome(store: DataStore, householdId: string): Promise<HomeData> {
  const [readers, loans, pending, home] = await Promise.all([
    loadReaders(store, householdId),
    loadLoans(store, householdId),
    store.listPendingReads(householdId),
    store.listHomeItems(householdId),
  ]);
  const newestKeys = home.slice(0, NEW_BOOKS).map((item) => item.isbn);
  const waitingKeys = [...new Set(pending.map((e) => e.isbn))].slice(0, 3);
  const books = new Map((await store.getBooks([...new Set([...newestKeys, ...waitingKeys])])).map((b) => [b.isbn, b]));
  const pick = (keys: string[]) => keys.flatMap((key) => books.get(key) ?? []);
  return {
    readers,
    loans,
    toCheck: {
      count: pending.length,
      perReader: readers
        .map(({ reader }) => ({ name: reader.display_name, count: pending.filter((e) => e.reader_id === reader.id).length }))
        .filter((row) => row.count > 0),
      books: pick(waitingKeys),
    },
    newest: pick(newestKeys),
    homeCount: home.length,
  };
}

/** Which greeting suits the hour. */
export function dayPart(hour: number): 'morning' | 'afternoon' | 'evening' {
  return hour >= 4 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening';
}
