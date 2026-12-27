import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { newNoIsbnBookKey, type Book, type DataStore } from '../data';
import { BookScanner } from '../scan/BookScanner';
import { fmt, strings } from '../strings';
import { BookSheet, type BookSheetMode } from './BookSheet';
import { BookLookupError, lookupIsbn, normaliseIsbn } from './lookup';

type State =
  | { kind: 'scan' }
  | { kind: 'looking'; isbn: string }
  | { kind: 'message'; text: string; isbn?: string };

/** The finder's parts, for a ScanSheet: `sheet` goes beside it, not in it. */
export interface BookFinderParts {
  camera: ReactNode;
  hint: string;
  info: ReactNode;
  footer: ReactNode;
  sheet: ReactNode;
}

/**
 * Finds the book in hand: scan its barcode, type the ISBN, or "No barcode?"
 * (title + photo, with a noisbn-… key). Uses the same rules as adding Home
 * books: a found book with a cover is ready; no cover or not found opens the
 * add/fix sheet. Calls onBook with a book that is saved in the store, then is
 * ready for the next one, with nothing left of the last.
 */
export function useBookFinder(store: DataStore, onBook: (book: Book) => void | Promise<void>): BookFinderParts {
  const t = strings.bookFinder;
  const [state, setState] = useState<State>({ kind: 'scan' });
  const [sheet, setSheet] = useState<BookSheetMode | null>(null);
  const [typed, setTyped] = useState('');
  const [showTyping, setShowTyping] = useState(false);
  const inputId = useId();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const onBookRef = useRef(onBook);
  useEffect(() => {
    onBookRef.current = onBook;
  });

  /** Hands the book over; the camera stays off until the caller has moved on. */
  const found = useCallback(async (book: Book) => {
    await onBookRef.current(book);
    setTyped('');
    setShowTyping(false);
    setState({ kind: 'scan' });
  }, []);

  const find = useCallback(
    async (isbn: string) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setState({ kind: 'looking', isbn });
      try {
        const book = await lookupIsbn(isbn, { store, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!book) {
          setState({ kind: 'scan' });
          setSheet({ kind: 'new', isbn });
        } else if (!book.cover_url) {
          setState({ kind: 'scan' });
          setSheet({ kind: 'add-cover', book });
        } else {
          await found(book);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const invalid = error instanceof BookLookupError && error.code === 'invalid_isbn';
        setState({ kind: 'message', text: invalid ? strings.lookup.invalidIsbn : strings.lookup.network, isbn: invalid ? undefined : isbn });
      }
    },
    [store, found],
  );

  const onTyped = (event: FormEvent) => {
    event.preventDefault();
    const isbn = normaliseIsbn(typed);
    if (!isbn) {
      setState({ kind: 'message', text: strings.lookup.invalidIsbn });
      return;
    }
    void find(isbn);
  };

  const info = (
    <>
      <div role="status">
        {state.kind === 'looking' && <p className="kid-lead">{fmt(strings.lookup.searching, { isbn: state.isbn })}</p>}
        {state.kind === 'message' && <p className="alert">{state.text}</p>}
      </div>
      <div className="row">
        {state.kind === 'message' && state.isbn && (
          <button type="button" className="btn" onClick={() => setSheet({ kind: 'new', isbn: state.isbn! })}>
            {strings.grownups.books.addManually}
          </button>
        )}
        <button type="button" className="btn" onClick={() => setSheet({ kind: 'new', isbn: newNoIsbnBookKey() })}>
          {t.noBarcode}
        </button>
        <button type="button" className="btn btn--quiet" aria-expanded={showTyping} onClick={() => setShowTyping((v) => !v)}>
          {t.typeIsbn}
        </button>
      </div>
      {showTyping && (
        <form className="row" onSubmit={onTyped}>
          <label htmlFor={inputId} className="visually-hidden">
            {t.typeIsbn}
          </label>
          <input
            id={inputId}
            className="input"
            inputMode="numeric"
            autoComplete="off"
            placeholder={strings.grownups.books.manualPlaceholder}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button type="submit" className="btn" disabled={!typed.trim()}>
            {strings.grownups.books.manualSubmit}
          </button>
        </form>
      )}
    </>
  );

  return {
    camera: state.kind === 'scan' && !sheet ? <BookScanner mode="book" hint={null} onIsbn={(isbn) => void find(isbn)} /> : 'off',
    hint: strings.scanner.hint,
    info,
    footer: state.kind === 'message' && (
      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => setState({ kind: 'scan' })}>
          {t.scanAgain}
        </button>
        {state.isbn && (
          <button type="button" className="btn" onClick={() => void find(state.isbn!)}>
            {strings.common.retry}
          </button>
        )}
      </div>
    ),
    sheet: sheet && (
      <BookSheet
        key={sheet.kind === 'new' ? sheet.isbn : sheet.book.isbn}
        mode={sheet}
        store={store}
        saveLabel={t.useThisBook}
        onSaved={(book) => {
          setSheet(null);
          setState({ kind: 'looking', isbn: book.isbn });
          void found(book);
        }}
        onClose={() => setSheet(null)}
      />
    ),
  };
}
