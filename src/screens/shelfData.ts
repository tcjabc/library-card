import { loadCollections, type CollectionView } from '../collections/load';
import type { Book, DataStore, HomeItem, ReadSummary, Reader } from '../data';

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

export async function loadShelf(store: DataStore, reader: Reader): Promise<ShelfData> {
  const [items, summaries] = await Promise.all([store.listHomeItems(reader.household_id), store.listReadSummaries(reader.id)]);
  const [books, collections] = await Promise.all([store.getBooks(items.map((i) => i.isbn)), loadCollections(store, reader.household_id, items)]);
  const bookByIsbn = new Map(books.map((b) => [b.isbn, b]));
  const summaryByIsbn = new Map(summaries.map((s) => [s.isbn, s]));
  return {
    entries: items.map((item) => ({ item, book: bookByIsbn.get(item.isbn) ?? null, summary: summaryByIsbn.get(item.isbn) ?? null })),
    collections,
    summaries: summaryByIsbn,
  };
}

export const SHELF_TABLES = ['home_items', 'books', 'covers', 'read_events', 'collections'] as const;
