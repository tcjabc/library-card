import { useCallback, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { SetSheet, ShelfSet } from '../../collections/KidsSet';
import { progressOf } from '../../collections/load';
import { progressText, setCover, shortProgressText } from '../../collections/setDisplay';
import { groupShelf, type ShelfItem } from '../../collections/shelfItems';
import { bookPages, useDataQuery, type DataStore, type Loan, type Reader } from '../../data';
import { useToday } from '../../lib/clock';
import { getLibraryView } from '../../library/libraryView';
import { loansInView } from '../../library/loans';
import { LoanActions, LoanCard, LoanFocusChips } from '../../screens/library/LoanCard';
import { LIBRARY_TABLES, loadLibrary } from '../../screens/library/libraryData';
import { useLoanActions } from '../../screens/library/useLoanActions';
import { loadShelf, SHELF_TABLES, type ShelfEntry } from '../../screens/shelfData';
import { pagesAtOpening } from '../../staircase/bookShapes';
import { fmt, strings } from '../../strings';
import { CoverCard } from '../CoverCard';
import { ReadButton, ReadState } from '../ReadButton';
import { readStateText } from '../readFlow';
import { useReadAction } from '../useReadAction';
import type { ShelfPlace } from './CoverShelf';
import type { SpineShelfBook } from './SpineShelf';

/**
 * The spine shelf prototype's books (#/dev/shelf): My Bookshelf's or Library Books', loaded and
 * acted on exactly as those screens do (their loaders, useReadAction, useLoanActions, the focus
 * view's chips and buttons), so the prototype shows real books and its buttons really work.
 */
export interface SpineSource {
  loading: boolean;
  books: SpineShelfBook[];
  /** The selected book's chips and buttons. */
  focusParts: (book: SpineShelfBook) => { chips: ReactNode; actions: ReactNode };
  /** Where there's no room for spines: the book on the cover shelf, as that screen shows it. */
  coverCard: (book: SpineShelfBook, place: ShelfPlace, onOpen: (from: HTMLElement) => void) => ReactNode;
  /** Sheets over the page: a read's, a set's. */
  overlays: ReactNode;
}

const tc = strings.collections;

/** My Bookshelf's books and sets, in the shelf's order. */
export function useHomeSpines(reader: Reader): SpineSource {
  const query = useCallback((s: DataStore) => loadShelf(s, reader.household_id, reader.id), [reader.household_id, reader.id]);
  const { data, store, loading } = useDataQuery(query, SHELF_TABLES);
  const { read, pending, sheet, waiting } = useReadAction(store, reader);
  const [drawnPages] = useState(pagesAtOpening);
  const [openSet, setOpenSet] = useState<string | null>(null);

  const titleOf = (entry: ShelfEntry) => entry.book?.title ?? strings.shelf.thisBook;
  const countOf = useCallback((isbn: string) => data?.summaries.get(isbn)?.count ?? 0, [data]);
  const progress = useMemo(() => progressOf(data?.collections ?? [], new Set(data?.summaries.keys() ?? [])), [data]);
  const items = useMemo(
    () =>
      groupShelf(
        data?.entries ?? [],
        (e) => e.item.id,
        (e) => e.book?.collection_id,
        data?.collections ?? [],
      ),
    [data],
  );
  const byKey = useMemo(() => new Map(items.map((it) => [it.key, it])), [items]);

  const books = useMemo(
    () =>
      items.map((it): SpineShelfBook => {
        if (it.kind === 'set') {
          const p = progress.get(it.view.collection.id)!;
          const title = it.view.collection.title;
          return {
            key: it.key,
            seed: it.view.collection.id,
            title,
            authors: [],
            coverUrl: setCover(it.view.collection, it.view.slots),
            count: 0,
            waiting: false,
            set: { books: it.view.slots.filter((s) => s.books.length > 0).length, progress: shortProgressText(p) },
            label: `${title}, ${tc.setBadge}. ${p.trophy ? tc.trophy : fmt(tc.progressLabel, { read: p.read, total: p.total })}`,
          };
        }
        const { entry } = it;
        const isbn = entry.item.isbn;
        const title = entry.book?.title ?? strings.shelf.thisBook;
        const count = data?.summaries.get(isbn)?.count ?? 0;
        return {
          key: it.key,
          seed: isbn,
          pages: drawnPages(isbn, bookPages(entry.book)),
          title,
          authors: entry.book?.authors ?? [],
          coverUrl: entry.book?.cover_url ?? null,
          count,
          waiting: waiting.has(isbn),
          set: null,
          label: [title, readStateText(count, waiting.has(isbn))].filter(Boolean).join(', '),
        };
      }),
    [items, progress, waiting, data, drawnPages],
  );

  const onRead = (isbn: string, title: string, click: MouseEvent<HTMLElement>) => read(isbn, title, countOf(isbn) > 0, click);

  const focusParts = (book: SpineShelfBook) => {
    const it = byKey.get(book.key) as ShelfItem<ShelfEntry> | undefined;
    if (!it) return { chips: null, actions: null };
    if (it.kind === 'set') {
      const p = progress.get(it.view.collection.id)!;
      return {
        chips: (
          <>
            <span className="set-badge set-badge--inline">{tc.setBadge}</span>
            <span className={`shelf-set__progress${p.trophy ? ' shelf-set__progress--trophy' : ''}`}>{progressText(p)}</span>
          </>
        ),
        actions: (
          <button type="button" className="btn btn--primary btn--big" aria-haspopup="dialog" onClick={() => setOpenSet(it.view.collection.id)}>
            {strings.spines.seeBooks}
          </button>
        ),
      };
    }
    const { entry } = it;
    const isbn = entry.item.isbn;
    return {
      chips: <ReadState count={countOf(isbn)} waiting={waiting.has(isbn)} />,
      actions: (
        <ReadButton
          title={titleOf(entry)}
          count={countOf(isbn)}
          disabled={pending.has(isbn)}
          waiting={waiting.has(isbn)}
          onRead={(e) => onRead(isbn, titleOf(entry), e)}
        />
      ),
    };
  };

  const coverCard = (book: SpineShelfBook, place: ShelfPlace, onOpen: (from: HTMLElement) => void) => {
    const it = byKey.get(book.key);
    if (it?.kind === 'set') {
      const p = progress.get(it.view.collection.id)!;
      return <ShelfSet collection={it.view.collection} slots={it.view.slots} progress={p} place={place} onOpen={() => setOpenSet(it.view.collection.id)} />;
    }
    return <CoverCard isbn={book.seed} title={book.title} coverUrl={book.coverUrl} count={book.count} waiting={book.waiting} place={place} onOpen={onOpen} />;
  };

  const opened = data?.collections.find((v) => v.collection.id === openSet);
  const overlays = (
    <>
      {opened && (
        <SetSheet
          collection={opened.collection}
          slots={opened.slots}
          progress={progress.get(opened.collection.id)!}
          countOf={countOf}
          waiting={waiting}
          pending={pending}
          onRead={(b, e) => onRead(b.isbn, b.title, e)}
          onClose={() => setOpenSet(null)}
        />
      )}
      {sheet}
    </>
  );

  return { loading, books, focusParts, coverCard, overlays };
}

/** Library Books' books that are out, in the reader's own view (Mine or My house), soonest due first. */
export function useLibrarySpines(reader: Reader): SpineSource {
  const today = useToday();
  const query = useCallback((s: DataStore) => loadLibrary(s, reader.household_id, reader.id), [reader.household_id, reader.id]);
  const { data, store, loading } = useDataQuery(query, LIBRARY_TABLES);
  const { read, pending, withPending, sheet, waiting } = useReadAction(store, reader);
  const titleOf = useCallback((loan: Loan) => data?.books.get(loan.isbn)?.title ?? strings.shelf.thisBook, [data]);
  const { loanButtons } = useLoanActions(store, reader, withPending, titleOf);
  const [drawnPages] = useState(pagesAtOpening);
  const view = getLibraryView(reader.id);
  const loans = useMemo(() => loansInView(data?.loans ?? [], view, reader.id).active, [data, view, reader.id]);
  const byKey = useMemo(() => new Map(loans.map((loan) => [loan.id, loan])), [loans]);
  const countOf = (loan: Loan) => data?.readCounts.get(loan.isbn) ?? 0;
  const borrowerOf = (loan: Loan) => (view === 'house' ? (data?.readers.get(loan.reader_id) ?? null) : null);

  const books = useMemo(
    () =>
      loans.map((loan): SpineShelfBook => {
        const book = data?.books.get(loan.isbn);
        const title = book?.title ?? strings.shelf.thisBook;
        const count = data?.readCounts.get(loan.isbn) ?? 0;
        return {
          key: loan.id,
          seed: loan.isbn,
          pages: drawnPages(loan.isbn, bookPages(book)),
          title,
          authors: book?.authors ?? [],
          coverUrl: book?.cover_url ?? null,
          count,
          waiting: waiting.has(loan.isbn),
          set: null,
          label: [title, readStateText(count, waiting.has(loan.isbn))].filter(Boolean).join(', '),
        };
      }),
    [loans, data, waiting, drawnPages],
  );

  const focusParts = (book: SpineShelfBook) => {
    const loan = byKey.get(book.key);
    if (!loan) return { chips: null, actions: null };
    return {
      chips: <LoanFocusChips loan={loan} today={today} readCount={countOf(loan)} waiting={waiting.has(loan.isbn)} borrower={borrowerOf(loan)} />,
      actions: (
        <>
          <ReadButton
            title={titleOf(loan)}
            count={countOf(loan)}
            disabled={pending.has(loan.isbn)}
            waiting={waiting.has(loan.isbn)}
            onRead={(e) => read(loan.isbn, titleOf(loan), countOf(loan) > 0, e)}
          />
          <LoanActions busy={pending.has(loan.isbn)} {...loanButtons(loan)} />
        </>
      ),
    };
  };

  const coverCard = (book: SpineShelfBook, place: ShelfPlace, onOpen: (from: HTMLElement) => void) => {
    const loan = byKey.get(book.key);
    if (!loan) return null;
    return (
      <LoanCard
        loan={loan}
        book={data?.books.get(loan.isbn) ?? null}
        readCount={countOf(loan)}
        waiting={waiting.has(loan.isbn)}
        today={today}
        borrower={borrowerOf(loan)}
        place={place}
        onOpen={onOpen}
      />
    );
  };

  return { loading, books, focusParts, coverCard, overlays: sheet };
}
