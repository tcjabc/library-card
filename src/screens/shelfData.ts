import { loadCollections, type CollectionView } from '../collections/load';
import type { Book, DataStore, HomeItem, Id, ReadSummary } from '../data';

/** My Bookshelf's data (Shelf.tsx, and the spine shelf prototype): the household's Home books with the reader's reads, and its collections. */

export interface ShelfEntry {
  item: HomeItem;
  book: Book | null;
  summary: ReadSummary | null;
}

export interface ShelfData {
  entries: ShelfEntry[];
  collections: CollectionView[];
  summaries: Map<string, ReadSummary>;
}

/**
 * Everything My Bookshelf shows. Takes ids, not the reader record: a query keyed on
 * the record starts afresh whenever it changes (a journey completing changes it), and for a moment there is no
 * data, so an open book view or set sheet closes and opens again on top of the celebration (1.50.3).
 */
export async function loadShelf(store: DataStore, householdId: Id, readerId: Id): Promise<ShelfData> {
  const [items, summaries] = await Promise.all([store.listHomeItems(householdId), store.listReadSummaries(readerId)]);
  const [books, collections] = await Promise.all([store.getBooks(items.map((i) => i.isbn)), loadCollections(store, householdId, items)]);
  const bookByIsbn = new Map(books.map((b) => [b.isbn, b]));
  const summaryByIsbn = new Map(summaries.map((s) => [s.isbn, s]));
  return {
    entries: items.map((item) => ({ item, book: bookByIsbn.get(item.isbn) ?? null, summary: summaryByIsbn.get(item.isbn) ?? null })),
    collections,
    summaries: summaryByIsbn,
  };
}

export const SHELF_TABLES = ['home_items', 'books', 'covers', 'read_events', 'collections'] as const;
