import type { Id } from '../data';
import { readStoredView, useStoredView, writeStoredView } from '../lib/viewChoice';

/**
 * My Bookshelf and Library Books as Covers (big whole covers, the default; a tap opens the book's
 * focus view) or a List (rows with a small cover and the buttons inline), remembered per screen
 * and per reader on this device (src/lib/viewChoice.ts). Spines (books standing on a shelf) is a
 * prototype: a stored "spines" reads as the default until it can be picked.
 */

export type BookView = 'covers' | 'spines' | 'list';
export type BookViewScreen = 'shelf' | 'library';

/** The views a reader can pick today, in the toggle's order. */
export const BOOK_VIEWS = ['covers', 'list'] as const satisfies readonly BookView[];

export const DEFAULT_BOOK_VIEW: BookView = 'covers';

/** A stored view: before 1.39.0 Covers was called "grid"; anything not pickable today is null (the default). */
export function parseBookView(stored: string): BookView | null {
  const view = stored === 'grid' ? 'covers' : stored;
  return (BOOK_VIEWS as readonly string[]).includes(view) ? (view as BookView) : null;
}

export const bookViewKey = (screen: BookViewScreen, readerId: Id) => `library-card:book-view:${screen}:${readerId}`;

export const getBookView = (screen: BookViewScreen, readerId: Id): BookView => readStoredView(bookViewKey(screen, readerId), DEFAULT_BOOK_VIEW, parseBookView);

export const setBookView = (screen: BookViewScreen, readerId: Id, view: BookView): void =>
  writeStoredView(bookViewKey(screen, readerId), view, DEFAULT_BOOK_VIEW);

/** The screen's Covers / List choice for the active reader: read again when the reader changes. */
export const useBookView = (screen: BookViewScreen, readerId: Id) => useStoredView(bookViewKey(screen, readerId), DEFAULT_BOOK_VIEW, parseBookView);
