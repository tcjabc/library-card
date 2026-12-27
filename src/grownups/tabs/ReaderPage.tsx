import { useCallback } from 'react';
import { useCardQr } from '../../cards/useCardQr';
import { useDataQuery, type DataStore, type Household } from '../../data';
import { href } from '../../router';
import { fmt, strings } from '../../strings';
import { AvatarRing } from '../../ui/AvatarRing';
import { Icon } from '../../ui/Icon';
import { Row, Rows } from '../../ui/Rows';
import { useToast } from '../../ui/Toast';
import { LibraryCardsSection } from '../cards/LibraryCardsSection';
import { tabPath } from '../helpers';
import type { ReaderRow } from '../readerProgress';

const t = strings.grownups.readerPage;
const tr = strings.grownups.readers;

interface ReaderPageProps {
  store: DataStore;
  household: Household;
  row: ReaderRow;
  /** Their reads waiting for a grown-up. */
  toCheck: number;
  onEdit: () => void;
  onReplace: () => void;
  onDelete: () => void;
}

/** Grown-ups > Family > one reader (1.70.0): their card, their reading, and what's set for them. */
export function ReaderPage({ store, household, row, toCheck, onEdit, onReplace, onDelete }: ReaderPageProps) {
  const { reader, journey, completed, booksRead, rereads } = row;
  const toast = useToast();
  const child = reader.kind === 'child';
  const qr = useCardQr(reader.card_token);
  const query = useCallback(
    async (s: DataStore) => {
      const [readers, libraries, cards, loans, notes] = await Promise.all([
        s.listReaders(household.id),
        s.listLibraries(household.id),
        s.listHouseholdLibraryCards(household.id),
        s.listLoans(household.id, { active: true }),
        s.listNotesForReader(reader.id),
      ]);
      return {
        readers,
        libraries,
        cards,
        loans: loans.filter((loan) => loan.reader_id === reader.id).length,
        waiting: notes.filter((note) => note.seen_at === null).length,
      };
    },
    [household.id, reader.id],
  );
  const { data } = useDataQuery(query, ['readers', 'libraries', 'library_cards', 'loans', 'parent_notes', 'note_views']);

  const check = async (needs_check: boolean) => {
    try {
      await store.updateReader(reader.id, { needs_check });
    } catch (error) {
      console.error('[readers] check setting', error);
      toast({ message: strings.bookSheet.saveError });
    }
  };

  return (
    <>
      <div className="gu-reader__bar">
        <a className="btn btn--small" href={href(tabPath('family'))}>
          <Icon name="back" /> {strings.grownups.tabs.family}
        </a>
        <button type="button" className="btn btn--small" onClick={onEdit}>
          <Icon name="edit" /> {tr.edit}
        </button>
      </div>
      <header className="gu-reader__who">
        <AvatarRing avatar={reader.avatar} progress={child && journey ? journey.progress / journey.steps : null} />
        <div>
          <h1>{reader.display_name}</h1>
          <p className="small muted">{child ? t.child : t.grownUp}</p>
        </div>
      </header>

      <div className="gu-groups">
        <div className="stack">
          <Rows heading={t.reading}>
            {toCheck > 0 && <Row icon="check" label={strings.reads.toCheckHeading} value={toCheck} href={href(tabPath('check'))} />}
            {child && (
              <Row
                icon="journey"
                label={t.journey}
                value={journey ? fmt(t.journeyValue, { journey: journey.title, progress: journey.progress, steps: journey.steps }) : t.noJourney}
              />
            )}
            {child && completed > 0 && <Row icon="finish" label={t.finished} value={completed} />}
            <Row icon="books" label={t.booksRead} value={rereads > 0 ? fmt(t.booksReadAgain, { count: booksRead, again: rereads }) : booksRead} />
            <Row icon="library" label={t.onLoan} value={data?.loans} href={href(tabPath('loans', { reader: reader.id }))} />
          </Rows>
          {child && (
            <Rows heading={t.withYou}>
              <Row icon="note" label={strings.grownups.parts.notes} value={data && data.waiting > 0 ? fmt(t.notesWaiting, { count: data.waiting }) : undefined} href={href(tabPath('notes'))} />
              <Row
                icon="check"
                label={tr.needsCheck}
                detail={tr.needsCheckHelp}
                control={<input type="checkbox" role="switch" checked={reader.needs_check} onChange={(e) => void check(e.target.checked)} />}
              />
            </Rows>
          )}
        </div>
        <div className="stack">
          <section className="stack card" aria-label={t.card}>
            <h2>{t.card}</h2>
            <div className="grownups__qr">{qr && <img src={qr} alt={fmt(tr.qrAlt, { name: reader.display_name })} />}</div>
            <div className="row">
              <a className="btn" href={href(tabPath('cards', { reader: reader.id }))}>
                <Icon name="print" /> {t.print}
              </a>
              <button type="button" className="btn" onClick={onReplace}>
                <Icon name="renew" /> {tr.replaceCard}
              </button>
            </div>
          </section>
          {data && <LibraryCardsSection store={store} household={household} readers={data.readers} libraries={data.libraries} cards={data.cards} only={reader.id} />}
          <Rows>
            <Row icon="remove" label={tr.delete} danger onClick={onDelete} />
          </Rows>
        </div>
      </div>
    </>
  );
}
