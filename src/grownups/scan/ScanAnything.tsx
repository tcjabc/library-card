import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { BookSheet, type BookSheetMode } from '../../books/BookSheet';
import { BookLookupError, lookupIsbn, normaliseIsbn } from '../../books/lookup';
import { CollectionEditor } from '../../collections/CollectionEditor';
import { CollectionForm } from '../../collections/CollectionForm';
import { DEFAULT_LOAN_DAYS, isNoIsbnBookKey, newNoIsbnBookKey, pickStickerWinner, useDataQuery, type Book, type DataStore, type Household, type Loan } from '../../data';
import { useToday } from '../../lib/clock';
import { formatCalendarDate } from '../../lib/dates';
import { dueDateIn } from '../../library/due';
import { DueStamp } from '../../library/DueStamp';
import { getLastLibraryId, setLastLibraryId } from '../../library/lastLibrary';
import { chooseLibrary } from '../../library/sticker';
import { BookScanner } from '../../scan/BookScanner';
import { ScanSheet } from '../../scan/ScanSheet';
import { useSignedInGrownUp } from '../../session/useSignedInGrownUp';
import { fmt, strings } from '../../strings';
import { BookCover } from '../../ui/BookCover';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { MyRead } from '../books/MyRead';
import { findSameTitle } from '../helpers';
import { LOAN_TABLES, loadLoans, loanLibrary } from '../loans/loansData';
import { LoanSlip } from '../loans/LoanSlip';
import { useAnyLoanActions } from '../loans/useAnyLoanActions';
import { defaultBorrower, whatIsIt } from './whatIsIt';

const t = strings.grownups.scan;

type Step =
  /** Waiting for a barcode. `sticker`: a new library sticker, kept for the book scanned next. */
  | { kind: 'scan'; note?: string; sticker?: string }
  | { kind: 'looking'; isbn: string }
  | { kind: 'message'; text: string; isbn?: string }
  | { kind: 'book'; book: Book; inHome: boolean }
  | { kind: 'sticker'; book: Book }
  | { kind: 'borrow'; book: Book; sticker: string | null };

interface ScanAnythingProps {
  store: DataStore;
  household: Household;
  onClose: () => void;
}

/**
 * The grown-ups' one Scan button (1.68.0): scan a book or a library's sticker, and what it is decides
 * what's offered (whatIsIt). A library book that's out: Renewed or Returned. A book on the shelf: "I
 * read this!". Anything else: add it to the shelf (or as a set), or borrow it for someone. Then it's
 * ready for the next one. A sticker nobody has yet is kept, and the book's own barcode asked for.
 */
export function ScanAnything({ store, household, onClose }: ScanAnythingProps) {
  const toast = useToast();
  const today = useToday();
  const me = useSignedInGrownUp();
  const [step, setStep] = useState<Step>({ kind: 'scan' });
  /** The sticker scanned before its book. */
  const [kept, setKept] = useState<string | null>(null);
  const [edit, setEdit] = useState<BookSheetMode | null>(null);
  const [same, setSame] = useState<{ books: Book[]; choose: (use: Book | 'add' | 'back') => void } | null>(null);
  const [newSet, setNewSet] = useState<Book | null>(null);
  const [openSet, setOpenSet] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [libraryPick, setLibraryPick] = useState<string | null | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const loansQuery = useCallback((s: DataStore) => loadLoans(s, household.id), [household.id]);
  const { data } = useDataQuery(loansQuery, LOAN_TABLES);
  const titleOf = (loan: Loan) => data?.books.get(loan.isbn)?.title ?? strings.shelf.thisBook;
  const loanActions = useAnyLoanActions(store, titleOf);

  /** Ready for the next one, with nothing left of the last. */
  const next = (note?: string) => {
    abort.current?.abort();
    setKept(null);
    setLibraryPick(undefined);
    setTyped('');
    setTyping(false);
    setStep({ kind: 'scan', note });
  };

  const showBook = async (book: Book) => setStep({ kind: 'book', book, inHome: (await store.getHomeItem(household.id, book.isbn)) !== null });

  const find = async (isbn: string) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setStep({ kind: 'looking', isbn });
    try {
      const book = await lookupIsbn(isbn, { store, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (book) return await showBook(book);
      // No catalogue knows it: add it by hand, then carry on with it.
      setStep({ kind: 'message', text: fmt(strings.lookup.notFound, { isbn }), isbn });
      setEdit({ kind: 'new', isbn });
    } catch (error) {
      if (controller.signal.aborted) return;
      const invalid = error instanceof BookLookupError && error.code === 'invalid_isbn';
      setStep({ kind: 'message', text: invalid ? strings.lookup.invalidIsbn : strings.lookup.network, isbn: invalid ? undefined : isbn });
    }
  };

  const onSticker = async (value: string) => {
    const match = pickStickerWinner(await store.findActiveLoansBySticker(household.id, value));
    const book = match && (await store.getBook(match.winner.isbn));
    if (book) return await showBook(book);
    setKept(value);
    setStep({ kind: 'scan', note: t.newSticker, sticker: value });
  };

  const onTyped = (event: FormEvent) => {
    event.preventDefault();
    const isbn = normaliseIsbn(typed);
    if (isbn) void find(isbn);
    else setStep({ kind: 'message', text: strings.lookup.invalidIsbn });
  };

  /** A book with no barcode can't be matched by its key: ask about shelf books with the same title. */
  const checkSame = async (title: string): Promise<boolean> => {
    const items = await store.listHomeItems(household.id);
    const books = findSameTitle(title, await store.getBooks(items.map((i) => i.isbn)));
    if (books.length === 0) return true;
    return new Promise<boolean>((resolve) => {
      setSame({
        books,
        choose: (choice) => {
          setSame(null);
          if (typeof choice === 'object') {
            setEdit(null);
            void showBook(choice);
          }
          resolve(choice === 'add');
        },
      });
    });
  };

  const save = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      console.error('[scan] save failed', error);
      toast({ message: strings.shelf.saveError });
    } finally {
      setBusy(false);
    }
  };

  const addToShelf = (book: Book) =>
    save(async () => {
      await store.putBook(book);
      await store.addHomeItem(household.id, book.isbn);
      next(fmt(strings.grownups.books.addedToast, { title: book.title }));
    });

  // Borrowing: for whom, from which library, due when.
  const readers = data?.readers ?? [];
  const libraries = data?.libraries ?? [];
  const borrower = defaultBorrower(readers.map((r) => r.id), picked, me?.id ?? null);
  const sticker = step.kind === 'borrow' ? step.sticker : null;
  const suggested = chooseLibrary(libraries, { sticker, lastUsedId: getLastLibraryId() }).library;
  const library = libraryPick === undefined ? suggested : (libraries.find((l) => l.id === libraryPick) ?? null);
  const due = dueDateIn(library?.default_loan_days ?? DEFAULT_LOAN_DAYS, today);
  const borrow = (book: Book) =>
    save(async () => {
      if (!borrower) return;
      await store.putBook(book);
      await store.createLoan({ household_id: household.id, reader_id: borrower, isbn: book.isbn, library_id: library?.id ?? null, sticker_barcode: sticker, due_date: due });
      if (library) setLastLibraryId(library.id);
      next(fmt(t.borrowed, { title: book.title, date: formatCalendarDate(due) }));
    });
  const startBorrow = (book: Book) => setStep(kept ? { kind: 'borrow', book, sticker: kept } : { kind: 'sticker', book });

  const covered = edit !== null || same !== null || newSet !== null || openSet !== null;
  const again = (
    <button type="button" className="btn" onClick={() => next()}>
      <Icon name="scan" /> {strings.grownups.books.scanAnother}
    </button>
  );
  const camera =
    step.kind === 'borrow' ? null : covered || (step.kind !== 'scan' && step.kind !== 'sticker') ? (
      'off'
    ) : step.kind === 'sticker' ? (
      <BookScanner key="sticker" mode="sticker" hint={null} onSticker={(value) => setStep({ kind: 'borrow', book: step.book, sticker: value })} />
    ) : (
      <BookScanner key="any" mode="any" hint={null} onIsbn={(isbn) => void find(isbn)} onSticker={(value) => void onSticker(value)} />
    );

  const loans = step.kind === 'book' && data ? data.active.filter((loan) => loan.isbn === step.book.isbn) : [];
  const is = step.kind === 'book' ? whatIsIt({ loans, inHome: step.inHome }) : null;

  const renew = (loan: Loan) => {
    loanActions.renew(loan);
    next();
  };
  const giveBack = (loan: Loan) => {
    loanActions.giveBack(loan);
    next();
  };
  /** The one copy that's out (nearly always): its Returned and Renewed are the pinned actions. */
  const only = is === 'out' && loans.length === 1 ? loans[0] : null;
  const holder = only && readers.find((r) => r.id === only.reader_id);

  let footer = null;
  if (step.kind === 'message') {
    footer = (
      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => next()}>
          {strings.bookFinder.scanAgain}
        </button>
        {step.isbn && (
          <button type="button" className="btn" onClick={() => void find(step.isbn!)}>
            {strings.common.retry}
          </button>
        )}
      </div>
    );
  } else if (step.kind === 'book') {
    footer = (
      <div className="row">
        {only && (
          <>
            <button type="button" className="btn btn--primary" aria-label={fmt(strings.grownups.loans.returnLabel, { title: step.book.title })} onClick={() => giveBack(only)}>
              <Icon name="returned" /> {strings.library.returned}
            </button>
            <button type="button" className="btn" aria-label={fmt(strings.grownups.loans.renewLabel, { title: step.book.title })} onClick={() => renew(only)}>
              <Icon name="renew" /> {strings.library.renewed}
            </button>
          </>
        )}
        {is === 'new' && (
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void addToShelf(step.book)}>
            <Icon name="add" /> {t.addToShelf}
          </button>
        )}
        {is !== 'out' && (
          <button type="button" className="btn" disabled={busy} onClick={() => startBorrow(step.book)}>
            <Icon name="library" /> {t.borrowIt}
          </button>
        )}
        {is !== 'new' && !only && again}
      </div>
    );
  } else if (step.kind === 'sticker') {
    footer = (
      <div className="row">
        <button type="button" className="btn" onClick={() => setStep({ kind: 'borrow', book: step.book, sticker: null })}>
          {t.noSticker}
        </button>
      </div>
    );
  } else if (step.kind === 'borrow') {
    footer = (
      <div className="row">
        <button type="button" className="btn btn--primary" disabled={busy || !borrower} onClick={() => void borrow(step.book)}>
          <Icon name="library" /> {t.saveLoan}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void showBook(step.book)}>
          {strings.common.back}
        </button>
      </div>
    );
  }

  return (
    <>
      <ScanSheet title={t.title} onClose={onClose} camera={camera} hint={step.kind === 'sticker' ? strings.borrow.stickerIntro : t.hint} footer={footer}>
        <div role="status">
          {step.kind === 'scan' && step.note && <p className="alert">{step.note}</p>}
          {step.kind === 'looking' && <p className="muted">{fmt(strings.lookup.searching, { isbn: step.isbn })}</p>}
          {step.kind === 'message' && <p className="alert">{step.text}</p>}
        </div>

        {(step.kind === 'book' || step.kind === 'sticker' || step.kind === 'borrow') && (
          <article className="grownups__result">
            <div className="grownups__result-cover">
              <BookCover title={step.book.title} coverUrl={step.book.cover_url} seed={step.book.isbn} />
            </div>
            <div className="stack">
              <h3>{step.book.title}</h3>
              {step.book.authors.length > 0 && <p className="small muted">{fmt(strings.common.byAuthors, { authors: step.book.authors.join(', ') })}</p>}
              {only ? (
                <p className="row">
                  <span className="small">
                    <span aria-hidden="true">{holder?.avatar}</span> {holder?.display_name ?? '?'} · {loanLibrary(data, only)}
                  </span>
                  <DueStamp due={only.due_date} today={today} />
                </p>
              ) : (
                is && <p className="small">{is === 'out' ? t.isOut : is === 'home' ? t.isHome : t.isNew}</p>
              )}
              {step.kind === 'book' && (
                <div className="row">
                  {me && <MyRead store={store} reader={me} book={step.book} small />}
                  {is === 'new' && (
                    <button type="button" className="btn btn--small" onClick={() => setNewSet(step.book)}>
                      <Icon name="collection" /> {strings.collections.addAsSet}
                    </button>
                  )}
                  {is === 'out' && (
                    <button type="button" className="btn btn--small" onClick={() => startBorrow(step.book)}>
                      <Icon name="library" /> {strings.borrow.borrowToo}
                    </button>
                  )}
                  {only && (
                    <button type="button" className="btn btn--small" onClick={() => next()}>
                      <Icon name="scan" /> {strings.grownups.books.scanAnother}
                    </button>
                  )}
                  {!step.book.cover_url && (
                    <button type="button" className="btn btn--small" onClick={() => setEdit({ kind: 'add-cover', book: step.book })}>
                      <Icon name="picture" /> {strings.bookSheet.addPhoto}
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        )}

        {is === 'out' && !only && data && (
          <LoanSlip data={data} loans={loans} today={today} busy={loanActions.busy} alwaysOpen onRenew={renew} onReturn={giveBack} />
        )}

        {step.kind === 'borrow' && (
          <>
            <Choice label={t.forWhom} options={readers.map((r) => ({ id: r.id, label: r.display_name, face: r.avatar }))} value={borrower} onPick={setPicked} />
            {libraries.length > 1 && (
              <Choice label={strings.borrow.whichLibrary} options={libraries.map((l) => ({ id: l.id, label: l.name }))} value={library?.id ?? null} onPick={setLibraryPick} />
            )}
            {libraries.length === 1 && library && <p className="muted">{fmt(strings.borrow.fromLibrary, { library: library.name })}</p>}
            <p>{fmt(strings.borrow.dueBackPreview, { date: formatCalendarDate(due) })}</p>
            {step.sticker && <p className="small muted">{fmt(strings.borrow.stickerScanned, { sticker: step.sticker })}</p>}
          </>
        )}

        {(step.kind === 'scan' || step.kind === 'message') && (
          <>
            <div className="row">
              <button type="button" className="btn btn--small" onClick={() => setEdit({ kind: 'new', isbn: (step.kind === 'message' && step.isbn) || newNoIsbnBookKey() })}>
                {step.kind === 'message' && step.isbn ? strings.grownups.books.addManually : strings.bookFinder.noBarcode}
              </button>
              <button type="button" className="btn btn--small btn--quiet" aria-expanded={typing} onClick={() => setTyping((v) => !v)}>
                {strings.bookFinder.typeIsbn}
              </button>
            </div>
            {typing && (
              <form className="row" onSubmit={onTyped}>
                <label htmlFor={inputId} className="visually-hidden">
                  {strings.bookFinder.typeIsbn}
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
        )}
      </ScanSheet>

      {edit && (
        <BookSheet
          key={edit.kind === 'new' ? edit.isbn : edit.book.isbn}
          mode={edit}
          store={store}
          saveLabel={strings.bookFinder.useThisBook}
          confirmSave={edit.kind === 'new' && isNoIsbnBookKey(edit.isbn) ? checkSame : undefined}
          onSaved={(book) => {
            setEdit(null);
            void showBook(book);
          }}
          onClose={() => setEdit(null)}
        />
      )}
      {same && <SameTitle books={same.books} onChoose={same.choose} />}
      {newSet && (
        <CollectionForm
          store={store}
          household={household}
          collection={null}
          initial={{ title: newSet.title, isbn: isNoIsbnBookKey(newSet.isbn) ? null : newSet.isbn, cover_url: newSet.cover_url }}
          onSaved={(c) => {
            setNewSet(null);
            setOpenSet(c.id);
          }}
          onOpenExisting={(id) => {
            setNewSet(null);
            setOpenSet(id);
          }}
          onClose={() => setNewSet(null)}
        />
      )}
      {openSet && (
        <CollectionEditor
          key={openSet}
          store={store}
          household={household}
          collectionId={openSet}
          onClose={() => {
            setOpenSet(null);
            next();
          }}
        />
      )}
    </>
  );
}

function Choice({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { id: string; label: string; face?: string }[];
  value: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <div className="stack">
      <p className="field-label">{label}</p>
      <div className="chip-row chip-row--dense" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" className="chip" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>
            {o.face && <span aria-hidden="true">{o.face} </span>}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A new book with no barcode has the title of one on the shelf: is it that one? */
function SameTitle({ books, onChoose }: { books: Book[]; onChoose: (choice: Book | 'add' | 'back') => void }) {
  const b = strings.grownups.books;
  return (
    <Sheet
      title={fmt(b.duplicateTitle, { title: books[0].title })}
      onClose={() => onChoose('back')}
      footer={
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={() => onChoose(books[0])}>
            {b.duplicateUse}
          </button>
          <button type="button" className="btn" onClick={() => onChoose('add')}>
            {b.duplicateAdd}
          </button>
        </div>
      }
    >
      <div className="stack">
        <p>{b.duplicateBody}</p>
        <ul className="grownups-books">
          {books.map((book) => (
            <li key={book.isbn} className="grownups-book">
              <div className="grownups-book__cover">
                <BookCover title={book.title} coverUrl={book.cover_url} seed={book.isbn} />
              </div>
              <div className="stack grownups-book__body">
                <p className="grownups__item-title">{book.title}</p>
                {book.authors.length > 0 && <p className="small muted">{book.authors.join(', ')}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
