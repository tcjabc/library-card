import { useCallback, useState } from 'react';
import { useDataQuery, type DataStore, type Loan } from '../../data';
import { useToday } from '../../lib/clock';
import { NoteEditor } from '../../notes/NoteEditor';
import { href } from '../../router';
import { useSignedInGrownUp } from '../../session/useSignedInGrownUp';
import { fmt, strings } from '../../strings';
import { AvatarRing } from '../../ui/AvatarRing';
import { BookCover } from '../../ui/BookCover';
import { Row, Rows } from '../../ui/Rows';
import { sortActiveLoans, tabPath } from '../helpers';
import { HOME_TABLES, loadHome, SLIP_LINES } from '../home/homeData';
import { LoanSlip } from '../loans/LoanSlip';
import { useAnyLoanActions } from '../loans/useAnyLoanActions';
import type { TabProps } from './types';

const t = strings.grownups.homeTab;

/**
 * Grown-ups > Home (1.67.0): the children's reads to check, every library book due back in the
 * household, how everyone is doing, and what's new on the shelf. A signed-in grown-up has their own
 * reading at the end.
 */
export function HomeTab({ store, household }: TabProps) {
  const me = useSignedInGrownUp();
  const today = useToday();
  const query = useCallback((s: DataStore) => loadHome(s, household.id), [household.id]);
  const { data } = useDataQuery(query, HOME_TABLES);
  const [writing, setWriting] = useState(false);
  const titleOf = (loan: Loan) => data?.loans.books.get(loan.isbn)?.title ?? strings.shelf.thisBook;
  const { renew, giveBack, busy } = useAnyLoanActions(store, titleOf);
  if (!data) return <p className="muted">{strings.common.loading}</p>;

  const { toCheck, newest, homeCount } = data;
  const loans = sortActiveLoans(data.loans.active, today);
  return (
    <div className="gu-home">
      {toCheck.count > 0 && (
        <a className="gu-home__check" href={href(tabPath('check'))}>
          <span className="gu-home__covers" aria-hidden="true">
            {toCheck.books.map((book) => (
              <BookCover key={book.isbn} title={book.title} coverUrl={book.cover_url} seed={book.isbn} fit="row" />
            ))}
          </span>
          <span className="gu-home__check-text">
            <strong>{toCheck.count === 1 ? strings.reads.hubBannerOne : fmt(strings.reads.hubBanner, { count: toCheck.count })}</strong>
            <span className="small muted">{toCheck.perReader.map((r) => `${r.name} ${r.count}`).join(' · ')}</span>
          </span>
          <span className="btn btn--small btn--primary">{t.check}</span>
        </a>
      )}

      <section className="stack gu-home__due" aria-labelledby="home-due">
        <div className="gu-home__head">
          <h2 id="home-due">{t.dueBack}</h2>
          {loans.length > 0 && (
            <a className="gu-home__all" href={href(tabPath('loans'))}>
              {loans.length === 1 ? t.allLoansOne : fmt(t.allLoans, { count: loans.length })}
            </a>
          )}
        </div>
        {loans.length > 0 ? (
          <LoanSlip data={data.loans} loans={loans.slice(0, SLIP_LINES)} today={today} busy={busy} onRenew={renew} onReturn={giveBack} />
        ) : (
          <p className="muted">{t.nothingDue}</p>
        )}
      </section>

      <div className="stack gu-home__side">
        <section className="stack" aria-labelledby="home-family">
          <div className="gu-home__head">
            <h2 id="home-family">{t.family}</h2>
            <a className="gu-home__all" href={href(tabPath('family'))}>
              {data.readers.length > 0 ? t.everyone : strings.grownups.readers.add}
            </a>
          </div>
          <ul className="gu-home__family">
            {data.readers.map(({ reader, booksRead, journey }) => (
              <li key={reader.id}>
                <a className="gu-home__person" href={href(tabPath('family', { reader: reader.id }))}>
                  <AvatarRing avatar={reader.avatar} progress={reader.kind === 'child' && journey ? journey.progress / journey.steps : null} />
                  <span>{reader.id === me?.id ? t.you : reader.display_name}</span>
                  <span className="small muted">
                    {reader.kind === 'child' && journey
                      ? fmt(t.progress, { progress: journey.progress, steps: journey.steps })
                      : fmt(t.read, { count: booksRead })}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <Rows>
          <Row icon="note" label={strings.notes.write} onClick={() => setWriting(true)} />
        </Rows>

        <section className="stack" aria-labelledby="home-new">
          <div className="gu-home__head">
            <h2 id="home-new">{t.newest}</h2>
            <a className="gu-home__all" href={href(tabPath('books'))}>
              {homeCount > 0 ? fmt(t.allBooks, { count: homeCount }) : t.addBooks}
            </a>
          </div>
          {newest.length > 0 && (
            <ul className="gu-home__shelf">
              {newest.map((book) => (
                <li key={book.isbn}>
                  <BookCover title={book.title} coverUrl={book.cover_url} seed={book.isbn} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {me && (
          <Rows heading={t.mine}>
            <Row icon="books" label={strings.hub.shelf} href={href('/shelf')} />
            <Row icon="library" label={strings.hub.library} href={href('/library')} />
            <Row icon="stack" label={strings.hub.staircase} href={href('/staircase')} />
          </Rows>
        )}
      </div>
      {writing && <NoteEditor store={store} householdId={household.id} note={null} authorId={me?.id ?? null} onClose={() => setWriting(false)} />}
    </div>
  );
}
