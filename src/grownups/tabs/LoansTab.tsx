import { useCallback, useState } from 'react';
import { useDataQuery, type DataStore, type Loan } from '../../data';
import { useToday } from '../../lib/clock';
import { DueChip } from '../../library/DueChip';
import { navigate, useHashQuery } from '../../router';
import { useSignedInGrownUp } from '../../session/useSignedInGrownUp';
import { fmt, strings } from '../../strings';
import { BookCover } from '../../ui/BookCover';
import { ConfirmSheet } from '../../ui/ConfirmSheet';
import { MoreMenu } from '../../ui/MoreMenu';
import { useToast } from '../../ui/Toast';
import { ViewToggle } from '../../ui/ViewToggle';
import { formatTimestampDate, sortActiveLoans, tabPath } from '../helpers';
import { LOAN_TABLES, loadLoans, loanLibrary } from '../loans/loansData';
import { LoanSlip } from '../loans/LoanSlip';
import { useAnyLoanActions } from '../loans/useAnyLoanActions';
import { MyRead } from '../books/MyRead';
import { useGrownUpSession } from '../useGrownUpSession';
import { useGrownUpView } from '../views';
import { LoanEditor } from './LoanEditor';
import type { TabProps } from './types';

const t = strings.grownups.loans;

/**
 * Grown-ups > Books > Borrowed: every library book out, overdue first, for everyone or one reader
 * (#/grownups/loans?reader=<id>), with Renewed and Returned, edit (every field), delete and duplicate
 * sticker flags. > Returned: the history, newest first. Each a List, or a Grid of cards (one choice
 * for both).
 */
export function LoansTab({ store, household, returned: history = false }: TabProps & { returned?: boolean }) {
  const me = useSignedInGrownUp();
  const toast = useToast();
  const { runAsGrownUp } = useGrownUpSession();
  const today = useToday();
  const readerFilter = useHashQuery().get('reader');
  const [editing, setEditing] = useState<Loan | null>(null);
  const [deleting, setDeleting] = useState<{ loan: Loan; title: string } | null>(null);
  const query = useCallback((s: DataStore) => loadLoans(s, household.id), [household.id]);
  const { data } = useDataQuery(query, LOAN_TABLES);
  const [view, setView] = useGrownUpView('loans');

  const readerById = new Map((data?.readers ?? []).map((r) => [r.id, r]));
  const filterReader = readerFilter ? readerById.get(readerFilter) : undefined;
  const mine = (loan: Loan) => !filterReader || loan.reader_id === filterReader.id;
  const active = data ? sortActiveLoans(data.active.filter(mine), today) : [];
  const returned = data ? data.returned.filter(mine) : [];
  const shown = history ? returned : active;

  const titleOf = (loan: Loan) => data?.books.get(loan.isbn)?.title ?? loan.isbn;
  const { renew, giveBack, busy } = useAnyLoanActions(store, titleOf);
  const libraryName = (loan: Loan) => loanLibrary(data, loan);
  const describe = (loan: Loan) =>
    [
      readerById.get(loan.reader_id)?.display_name ?? '?',
      libraryName(loan),
      loan.sticker_barcode ? fmt(t.sticker, { sticker: loan.sticker_barcode }) : null,
      loan.renew_count ? fmt(t.renewals, { count: loan.renew_count }) : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const setFilter = (readerId: string | null) =>
    navigate(tabPath(history ? 'returned' : 'loans', readerId ? { reader: readerId } : undefined), { replace: true });

  /** One loan as a Grid card: whole cover, title, borrower, library and sticker, due chip (or returned date); Edit / Delete in ⋯. */
  const card = (loan: Loan) => {
    const title = titleOf(loan);
    const reader = readerById.get(loan.reader_id);
    const book = data?.books.get(loan.isbn);
    const details = [
      libraryName(loan),
      loan.sticker_barcode ? fmt(t.sticker, { sticker: loan.sticker_barcode }) : null,
      loan.renew_count ? fmt(t.renewals, { count: loan.renew_count }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <li key={loan.id} className="gu-card gu-card--loan">
        <BookCover title={title} coverUrl={book?.cover_url ?? null} seed={loan.isbn} fit="whole" />
        <div className="stack grownups-book__body">
          <p className="gu-card__title">{title}</p>
          <p className="small">
            <span aria-hidden="true">{reader?.avatar}</span> {reader?.display_name ?? '?'}
          </p>
          <p className="small muted">{details}</p>
          {loan.returned_at === null ? (
            <div className="row">
              <DueChip due={loan.due_date} today={today} />
              {data?.duplicates.get(loan.id) && <span className="due-chip due-chip--overdue">{t.duplicate}</span>}
              {loan.reader_id === me?.id && <MyRead store={store} reader={me} book={{ isbn: loan.isbn, title }} small />}
            </div>
          ) : (
            <p className="small muted">{fmt(t.returnedOn, { date: formatTimestampDate(loan.returned_at) })}</p>
          )}
        </div>
        <MoreMenu
          label={fmt(strings.grownups.moreFor, { name: title })}
          items={[
            ...(loan.returned_at === null
              ? [
                  { label: strings.library.renewed, onSelect: () => renew(loan) },
                  { label: strings.library.returned, onSelect: () => giveBack(loan) },
                ]
              : []),
            { label: t.edit, onSelect: () => setEditing(loan) },
            { label: t.delete, onSelect: () => setDeleting({ loan, title }), danger: true },
          ]}
        />
      </li>
    );
  };

  return (
    <>
      <section className="gu-books">
        <h2 className="visually-hidden">{fmt(history ? t.returnedHeading : t.heading, { count: shown.length })}</h2>
        <div className="gu-books__aside">
          {data && data.active.length + data.returned.length > 0 && (
            <ViewToggle view={view} onChange={setView} label={strings.grownups.viewLabel} dense />
          )}
        </div>
        {data && data.readers.length > 1 && (
          <div className="chip-row chip-row--dense" role="group" aria-label={t.filterLabel}>
            <button type="button" className="chip" aria-pressed={!filterReader} onClick={() => setFilter(null)}>
              {t.everyone}
            </button>
            {data.readers.map((r) => (
              <button key={r.id} type="button" className="chip" aria-pressed={filterReader?.id === r.id} onClick={() => setFilter(r.id)}>
                {r.avatar} {r.display_name}
              </button>
            ))}
          </div>
        )}
        {data && shown.length === 0 && <p className="muted">{history ? t.returnedNone : filterReader ? fmt(t.noneFor, { name: filterReader.display_name }) : t.none}</p>}
        {view === 'grid' ? (
          shown.length > 0 && <ul className="gu-grid">{shown.map(card)}</ul>
        ) : history ? (
          <ul className="dev-list">
            {returned.map((loan) => (
              <li key={loan.id} className="dev-list__row">
                <div className="stack">
                  <p className="grownups__item-title">{titleOf(loan)}</p>
                  <p className="small muted">
                    {describe(loan)} · {fmt(t.returnedOn, { date: formatTimestampDate(loan.returned_at!) })}
                  </p>
                </div>
                <div className="row">
                  <button type="button" className="btn btn--small" onClick={() => setEditing(loan)}>
                    {t.edit}
                  </button>
                  <button type="button" className="btn btn--small btn--quiet" onClick={() => setDeleting({ loan, title: titleOf(loan) })}>
                    {t.delete}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          data &&
          active.length > 0 && (
            <LoanSlip
              data={data}
              loans={active}
              today={today}
              busy={busy}
              alwaysOpen
              onRenew={renew}
              onReturn={giveBack}
              extra={(loan) => loan.reader_id === me?.id && <MyRead store={store} reader={me} book={{ isbn: loan.isbn, title: titleOf(loan) }} small />}
              more={(loan) => [
                { label: t.edit, onSelect: () => setEditing(loan) },
                { label: t.delete, onSelect: () => setDeleting({ loan, title: titleOf(loan) }), danger: true },
              ]}
            />
          )
        )}
      </section>

      {editing && data && (
        <LoanEditor key={editing.id} store={store} loan={editing} readers={data.readers} libraries={data.libraries} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <ConfirmSheet
          title={fmt(t.deleteTitle, { title: deleting.title })}
          confirmLabel={t.deleteConfirm}
          danger
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            runAsGrownUp(async () => {
              await store.deleteLoan(deleting.loan.id);
              setDeleting(null);
              toast({ message: fmt(t.deleted, { title: deleting.title }) });
            }, strings.gate.reasonDeleteLoan)
          }
        >
          <p>{t.deleteBody}</p>
        </ConfirmSheet>
      )}
    </>
  );
}
