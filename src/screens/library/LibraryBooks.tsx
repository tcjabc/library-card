import { useCallback, useState, type ReactNode } from 'react';
import { BookList } from '../../books/BookList';
import { useBookView } from '../../books/bookView';
import { BookViewToggle } from '../../books/BookViewToggle';
import { ReadButton } from '../../books/ReadButton';
import { CoverShelf, type ShelfPlace } from '../../books/shelf/CoverShelf';
import { useReadAction } from '../../books/useReadAction';
import { useDataQuery, type DataStore, type Loan, type Reader } from '../../data';
import { useToday } from '../../lib/clock';
import { getLibraryView, setLibraryView } from '../../library/libraryView';
import { loansInView, type LibraryView } from '../../library/loans';
import { isSearching, searchBooks } from '../../lib/search';
import { fmt, strings } from '../../strings';
import { BookFocus } from '../../ui/BookFocus';
import { Icon, PaperIcon } from '../../ui/Icon';
import { NoSearchMatch, SearchBar } from '../../ui/SearchBar';
import { useReaderSearch } from '../../ui/useReaderSearch';
import { BackToHub } from '../BackToHub';
import { BorrowSheet } from './BorrowSheet';
import { LoanActions, LoanCard, LoanFocusChips, LoanRow } from './LoanCard';
import { ReturnSheet } from './ReturnSheet';
import { useLoanActions } from './useLoanActions';
import { LIBRARY_TABLES, loadLibrary } from './libraryData';

/**
 * #/library — library books (public-library loans; Home Library books are on the Shelf), for the
 * active reader ("Mine") or the whole house ("My house"): what's out (soonest due first),
 * borrowing and returning by scan, and the books given back, as Covers (on shelves, CoverShelf;
 * a tap opens the book's focus view with its buttons) or a List (the buttons inline). Any book's "I read this!" records
 * the read for the active reader; Renewed / Returned only show on their own loans. "Find a book"
 * narrows both lists (what's out and the returned books) within Mine or My house.
 */

export function LibraryBooks({ reader }: { reader: Reader }) {
  const t = strings.library;
  const today = useToday();
  const [sheet, setSheet] = useState<'borrow' | 'return' | null>(null);
  const [view, setView] = useState<LibraryView>(() => getLibraryView(reader.id));
  const [search, setSearch] = useReaderSearch(reader.id);
  const [bookView, setBookView] = useBookView('library', reader.id);
  /** The loan whose focus view is open, and the cover that opened it. */
  const [focus, setFocus] = useState<{ id: string; from: HTMLElement } | null>(null);
  const choose = (next: LibraryView) => {
    setView(next);
    setLibraryView(reader.id, next);
  };

  const query = useCallback((s: DataStore) => loadLibrary(s, reader.household_id, reader.id), [reader.household_id, reader.id]);
  const { data, store, loading } = useDataQuery(query, LIBRARY_TABLES);
  const { read, pending, withPending, sheet: readSheet, waiting } = useReadAction(store, reader);

  const titleOf = (loan: Loan) => data?.books.get(loan.isbn)?.title ?? strings.shelf.thisBook;
  const { renew, giveBack, loanButtons } = useLoanActions(store, reader, withPending, titleOf);

  const inView = loansInView(data?.loans ?? [], view, reader.id);
  const searchable = (loan: Loan) => ({ title: titleOf(loan), authors: data?.books.get(loan.isbn)?.authors ?? [] });
  const active = searchBooks(inView.active, search, searchable);
  const returned = searchBooks(inView.returned, search, searchable);
  const searching = isSearching(search);
  const anyLoans = inView.active.length + inView.returned.length > 0;
  const house = view === 'house';
  const countOf = (loan: Loan) => data?.readCounts.get(loan.isbn) ?? 0;
  const coverOf = (loan: Loan) => data?.books.get(loan.isbn)?.cover_url ?? null;
  const borrowerOf = (loan: Loan) => (house ? (data?.readers.get(loan.reader_id) ?? null) : null);
  /** One card on the shelf (a tap opens its focus view) or, with no place, a List row (its buttons inline); the borrower's avatar in My house. */
  const card = (loan: Loan, place: ShelfPlace | null) => {
    const shared = {
      loan,
      book: data?.books.get(loan.isbn) ?? null,
      readCount: countOf(loan),
      waiting: waiting.has(loan.isbn),
      today,
      borrower: borrowerOf(loan),
    };
    if (place) return <LoanCard {...shared} place={place} onOpen={(from) => setFocus({ id: loan.id, from })} />;
    const own = loan.reader_id === reader.id;
    return (
      <LoanRow
        key={loan.id}
        {...shared}
        busy={pending.has(loan.isbn)}
        onRead={(e) => read(loan.isbn, titleOf(loan), countOf(loan) > 0, e)}
        onRenew={own ? () => renew(loan) : undefined}
        onReturn={own ? () => giveBack(loan) : undefined}
      />
    );
  };
  // Found among all loans, not just those showing (a search or the view may change while it's open).
  const focused = focus ? data?.loans.find((loan) => loan.id === focus.id) : undefined;
  const focusedBorrower = focused ? borrowerOf(focused) : null;

  return (
    <main className="page page--kid page--wide page--books page--sky">
      <div className="books-bar">
        <BackToHub />
        <h1 className="paper-tag paper-tag--large books-bar__title">
          <PaperIcon name="library" /> {t.title}
        </h1>
        {anyLoans && <SearchBar value={search} onChange={setSearch} />}
        {anyLoans && <BookViewToggle view={bookView} onChange={setBookView} />}
      </div>

      {/* Mine / My house, then Borrow and Return: one row where the width allows. */}
      <div className="books-tools">
        <div className="books-filters" role="group" aria-label={t.viewLabel}>
          <button type="button" className={`paper-tag paper-tag--${house ? 'filter' : 'chosen'} books-filter`} aria-pressed={!house} onClick={() => choose('mine')}>
            {t.viewMine}
          </button>
          <button type="button" className={`paper-tag paper-tag--${house ? 'chosen' : 'filter'} books-filter`} aria-pressed={house} onClick={() => choose('house')}>
            {t.viewHouse}
          </button>
        </div>

        <div className="books-filters">
          <button type="button" className="paper-tag paper-tag--chosen books-filter books-filter--action" disabled={!store} onClick={() => setSheet('borrow')}>
            <Icon name="scan" /> {t.scanBook}
          </button>
          <button type="button" className="paper-tag books-filter books-filter--action" disabled={!store} onClick={() => setSheet('return')}>
            <Icon name="returned" /> {t.scanToReturn}
          </button>
        </div>

      </div>

      {loading ? (
        <p className="muted">{strings.common.loading}</p>
      ) : searching && active.length === 0 ? (
        // Nothing out matches; the returned books that do are below.
        returned.length === 0 && <NoSearchMatch query={search} onClear={() => setSearch('')} />
      ) : active.length === 0 ? (
        <div className="empty-state">
          <PaperIcon name="library" className="kid-picture" />
          <p className="kid-lead">{house ? t.emptyHouse : t.empty}</p>
        </div>
      ) : (
        <Loans loans={active} list={bookView === 'list'} label={house ? t.activeLabelHouse : t.activeLabel} show={card} coverOf={coverOf} />
      )}

      {returned.length > 0 && (
        // Opened while searching, so the matches show.
        <details className="returned-books" open={searching || undefined}>
          <summary className="returned-books__summary">{fmt(t.returnedHeading, { count: returned.length })}</summary>
          <Loans loans={returned} list={bookView === 'list'} show={card} coverOf={coverOf} />
        </details>
      )}

      {store && sheet === 'borrow' && <BorrowSheet store={store} reader={reader} today={today} onClose={() => setSheet(null)} />}
      {store && sheet === 'return' && <ReturnSheet store={store} reader={reader} onClose={() => setSheet(null)} />}
      {focused && (
        <BookFocus
          title={titleOf(focused)}
          authors={data?.books.get(focused.isbn)?.authors ?? []}
          coverUrl={data?.books.get(focused.isbn)?.cover_url ?? null}
          seed={focused.isbn}
          chips={<LoanFocusChips loan={focused} today={today} readCount={countOf(focused)} waiting={waiting.has(focused.isbn)} borrower={focusedBorrower} />}
          returnFocus={focus?.from}
          onClose={() => setFocus(null)}
        >
          <ReadButton
            title={titleOf(focused)}
            count={countOf(focused)}
            disabled={pending.has(focused.isbn)}
            waiting={waiting.has(focused.isbn)}
            onRead={(e) => read(focused.isbn, titleOf(focused), countOf(focused) > 0, e)}
          />
          <LoanActions
            busy={pending.has(focused.isbn)}
            {...loanButtons(focused)}
            onReturn={
              loanButtons(focused).onReturn &&
              (() => {
                // The book leaves the list: the view closes first, so the toast (with Undo) shows on the page.
                setFocus(null);
                giveBack(focused);
              })
            }
          />
        </BookFocus>
      )}
      {/* After the focus view: a read's sheet opens over it. */}
      {readSheet}
    </main>
  );
}

/** Loans on the cover shelf, or as List rows. */
function Loans({
  loans,
  list,
  label,
  show,
  coverOf,
}: {
  loans: Loan[];
  list: boolean;
  label?: string;
  show: (loan: Loan, place: ShelfPlace | null) => ReactNode;
  coverOf: (loan: Loan) => string | null;
}) {
  if (list) return <BookList items={loans} keyOf={(loan) => loan.id} renderRow={(loan) => show(loan, null)} label={label} />;
  return <CoverShelf items={loans} keyOf={(loan) => loan.id} coverOf={coverOf} renderItem={show} label={label} />;
}
