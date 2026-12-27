import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useCardQr } from '../../cards/useCardQr';
import {
  READER_KINDS,
  isDataStoreError,
  useDataQuery,
  type DataStore,
  type DeleteReaderPreview,
  type Household,
  type Reader,
  type ReaderKind,
} from '../../data';
import { AvatarPicker } from '../../readers/AvatarPicker';
import { DEFAULT_AVATAR } from '../../readers/avatars';
import { href, navigate, useHashQuery } from '../../router';
import { clearActiveReader, getActiveReaderId } from '../../session/activeReader';
import { fmt, strings } from '../../strings';
import { ConfirmSheet } from '../../ui/ConfirmSheet';
import { Row, Rows } from '../../ui/Rows';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { tabPath } from '../helpers';
import { loadReaders, READER_TABLES, type ReaderRow } from '../readerProgress';
import { useGrownUpSession } from '../useGrownUpSession';
import { ReaderPage } from './ReaderPage';
import type { TabProps } from './types';
import { Icon } from '../../ui/Icon';

const t = strings.grownups.readers;

type Dialog =
  | { kind: 'edit'; reader: Reader | null }
  | { kind: 'replace'; reader: Reader }
  | { kind: 'new-card'; reader: Reader }
  | { kind: 'delete'; reader: Reader; preview: DeleteReaderPreview };

function statsLine({ booksRead, rereads }: ReaderRow): string {
  return `${booksRead === 1 ? t.booksReadOne : fmt(t.booksRead, { count: booksRead })} · ${rereads === 1 ? t.rereadsOne : fmt(t.rereads, { count: rereads })}`;
}

function journeyLine({ journey, completed }: ReaderRow): string {
  const now = journey ? fmt(t.journeyNow, { emoji: journey.emoji, journey: journey.title, progress: journey.progress, steps: journey.steps }) : t.noJourney;
  return completed > 0 ? `${now} · ${completed === 1 ? t.completedOne : fmt(t.completed, { count: completed })}` : now;
}

/** Grown-ups > Family: who reads here, each with a page of their own (ReaderPage), and what's for everyone. */
export function ReadersTab({ store, household }: TabProps) {
  const toast = useToast();
  const { runAsGrownUp } = useGrownUpSession();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const query = useCallback((s: DataStore) => loadReaders(s, household.id), [household.id]);
  const { data: rows } = useDataQuery(query, READER_TABLES);
  const pendingQuery = useCallback((s: DataStore) => s.listPendingReads(household.id), [household.id]);
  const { data: pendingReads = [] } = useDataQuery(pendingQuery, ['read_events']);
  const toCheck = new Map<string, number>();
  for (const event of pendingReads) toCheck.set(event.reader_id, (toCheck.get(event.reader_id) ?? 0) + 1);
  /** One reader's page (?reader=id); a reader who's gone, or none: the list. */
  const readerId = useHashQuery().get('reader');
  const open = rows?.find((row) => row.reader.id === readerId);
  const gone = Boolean(readerId && rows && !open);
  useEffect(() => {
    if (gone) navigate(tabPath('family'), { replace: true });
  }, [gone]);

  const askDelete = async (reader: Reader) => {
    const preview = await store.previewDeleteReader(reader.id);
    setDialog({ kind: 'delete', reader, preview });
  };

  return (
    <>
      {open ? (
        <ReaderPage
          key={open.reader.id}
          store={store}
          household={household}
          row={open}
          toCheck={toCheck.get(open.reader.id) ?? 0}
          onEdit={() => setDialog({ kind: 'edit', reader: open.reader })}
          onReplace={() => setDialog({ kind: 'replace', reader: open.reader })}
          onDelete={() => void askDelete(open.reader)}
        />
      ) : (
        <>
          <Rows>
            {rows?.map((row) => {
              const { reader } = row;
              const waiting = toCheck.get(reader.id) ?? 0;
              return (
                <Row
                  key={reader.id}
                  face={reader.avatar}
                  label={reader.display_name}
                  detail={
                    <>
                      {reader.kind === 'grown_up' && `${t.grownUpTag} · `}
                      {statsLine(row)}
                      {reader.kind === 'child' && (
                        <>
                          <br />
                          {journeyLine(row)}
                        </>
                      )}
                    </>
                  }
                  value={waiting > 0 ? fmt(t.toCheck, { count: waiting }) : undefined}
                  href={href(tabPath('family', { reader: reader.id }))}
                />
              );
            })}
            <Row icon="add" label={t.add} onClick={() => setDialog({ kind: 'edit', reader: null })} />
          </Rows>
          {rows && rows.length === 0 && <p className="muted">{t.none}</p>}
          <Rows heading={strings.grownups.readerPage.forEveryone}>
            {pendingReads.length > 0 && <Row icon="check" label={strings.reads.toCheckHeading} value={pendingReads.length} href={href(tabPath('check'))} />}
            <Row icon="note" label={strings.grownups.parts.notes} href={href(tabPath('notes'))} />
            <Row icon="journey" label={strings.grownups.parts.journeys} href={href(tabPath('journeys'))} />
            <Row icon="card" label={strings.grownups.parts.cards} href={href(tabPath('cards'))} />
          </Rows>
        </>
      )}

      {dialog?.kind === 'edit' && (
        <ReaderForm key={dialog.reader?.id ?? 'new'} store={store} household={household} reader={dialog.reader} onClose={() => setDialog(null)} />
      )}

      {dialog?.kind === 'replace' && (
        <ConfirmSheet
          title={fmt(t.replaceTitle, { name: dialog.reader.display_name })}
          confirmLabel={t.replaceConfirm}
          danger
          onClose={() => setDialog(null)}
          onConfirm={() =>
            runAsGrownUp(async () => {
              const next = await store.rotateCardToken(dialog.reader.id);
              toast({ message: fmt(t.replaced, { name: next.display_name }) });
              setDialog({ kind: 'new-card', reader: next });
            }, strings.gate.reasonRotate)
          }
        >
          <p>{t.replaceBody}</p>
        </ConfirmSheet>
      )}

      {dialog?.kind === 'new-card' && <NewCardSheet reader={dialog.reader} onClose={() => setDialog(null)} />}

      {dialog?.kind === 'delete' && dialog.preview.activeLoans > 0 && (
        <Sheet
          title={fmt(t.blockedTitle, { name: dialog.reader.display_name })}
          onClose={() => setDialog(null)}
          footer={
            <div className="row">
              <a className="btn btn--primary" href={href(tabPath('loans', { reader: dialog.reader.id }))}>
                {fmt(t.blockedLink, { name: dialog.reader.display_name })}
              </a>
              <button type="button" className="btn" onClick={() => setDialog(null)}>
                {strings.common.close}
              </button>
            </div>
          }
        >
          <p>
            {dialog.preview.activeLoans === 1
              ? fmt(t.blockedBodyOne, { name: dialog.reader.display_name })
              : fmt(t.blockedBody, { name: dialog.reader.display_name, count: dialog.preview.activeLoans })}
          </p>
        </Sheet>
      )}

      {dialog?.kind === 'delete' && dialog.preview.activeLoans === 0 && (
        <ConfirmSheet
          title={fmt(t.deleteTitle, { name: dialog.reader.display_name })}
          confirmLabel={fmt(t.deleteConfirm, { name: dialog.reader.display_name })}
          danger
          onClose={() => setDialog(null)}
          onConfirm={() =>
            runAsGrownUp(async () => {
              try {
                await store.deleteReader(dialog.reader.id);
              } catch (error) {
                // A loan was added meanwhile (another tab): show why instead.
                if (isDataStoreError(error, 'blocked')) return void (await askDelete(dialog.reader));
                throw error;
              }
              // This device was signed in as them: nobody is now.
              if (getActiveReaderId() === dialog.reader.id) clearActiveReader();
              setDialog(null);
              toast({ message: fmt(t.deleted, { name: dialog.reader.display_name }) });
            }, strings.gate.reasonDeleteReader)
          }
        >
          <p>{fmt(t.deleteBody, { name: dialog.reader.display_name })}</p>
          <ul className="grownups__counts">
            <li>{fmt(t.deleteReads, { reads: dialog.preview.readEvents, books: dialog.preview.booksRead })}</li>
            {dialog.preview.notes > 0 && <li>{fmt(t.deleteNotes, { count: dialog.preview.notes })}</li>}
            <li>{fmt(t.deleteJourneys, { count: dialog.preview.journeys })}</li>
            <li>{fmt(t.deleteLoans, { count: dialog.preview.returnedLoans })}</li>
            {dialog.preview.libraryCards > 0 && <li>{fmt(t.deleteLibraryCards, { count: dialog.preview.libraryCards })}</li>}
          </ul>
          <p className="alert">{t.deleteWarning}</p>
        </ConfirmSheet>
      )}
    </>
  );
}

function ReaderForm({ store, household, reader, onClose }: { store: DataStore; household: Household; reader: Reader | null; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(reader?.display_name ?? '');
  const [avatar, setAvatar] = useState<string>(reader?.avatar ?? DEFAULT_AVATAR);
  const [kind, setKind] = useState<ReaderKind>(reader?.kind ?? 'child');
  const [needsCheck, setNeedsCheck] = useState<boolean>(reader?.kind === 'child' ? reader.needs_check : true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameId = useId();
  const kindId = useId();
  const formId = useId();

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const displayName = name.trim();
    if (!displayName) return setError(t.nameRequired);
    setBusy(true);
    try {
      // Turning the check off leaves reads already waiting as they are: they still wait.
      const fields = { display_name: displayName, avatar, kind, needs_check: kind === 'child' && needsCheck };
      if (reader) await store.updateReader(reader.id, fields);
      else await store.createReader({ household_id: household.id, ...fields });
      toast({ message: fmt(reader ? t.saved : t.created, { name: displayName }) });
      onClose();
    } catch (err) {
      console.error('[readers] save failed', err);
      setError(strings.bookSheet.saveError);
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={reader ? fmt(t.editTitle, { name: reader.display_name }) : t.addTitle}
      onClose={onClose}
      footer={
        <div className="row">
          <button type="submit" form={formId} className="btn btn--primary" disabled={busy}>
            {t.save}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {strings.common.cancel}
          </button>
        </div>
      }
    >
      <form id={formId} className="stack" onSubmit={(e) => void save(e)} noValidate>
        <label htmlFor={nameId} className="field-label">
          {t.name}
        </label>
        <input
          id={nameId}
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          placeholder={t.namePlaceholder}
        />
        <AvatarPicker value={avatar} onChange={setAvatar} legend={t.avatar} />
        <div className="stack">
          <p className="field-label" id={kindId}>
            {t.kindLegend}
          </p>
          <div className="chip-row chip-row--dense" role="group" aria-labelledby={kindId} aria-describedby={`${kindId}-help`}>
            {READER_KINDS.map((value) => (
              <button key={value} type="button" className="chip" aria-pressed={kind === value} onClick={() => setKind(value)}>
                {t.kinds[value]}
              </button>
            ))}
          </div>
          <p id={`${kindId}-help`} className="small muted">
            {t.kindHelp}
          </p>
        </div>
        {kind === 'child' && (
          <div className="stack">
            <label className="grownups__check">
              <input type="checkbox" role="switch" checked={needsCheck} onChange={(e) => setNeedsCheck(e.target.checked)} aria-describedby={`${kindId}-check-help`} />
              {t.needsCheck}
            </label>
            <p id={`${kindId}-check-help`} className="small muted">
              {t.needsCheckHelp}
            </p>
          </div>
        )}
        {error && (
          <p className="alert alert--danger" role="alert">
            {error}
          </p>
        )}
      </form>
    </Sheet>
  );
}

function NewCardSheet({ reader, onClose }: { reader: Reader; onClose: () => void }) {
  const qr = useCardQr(reader.card_token);
  return (
    <Sheet
      title={fmt(t.newCardTitle, { name: reader.display_name })}
      onClose={onClose}
      footer={
        <div className="row">
          <a className="btn btn--primary" href={href(tabPath('cards', { reader: reader.id }))}>
            <Icon name="print" /> {t.printCard}
          </a>
          <button type="button" className="btn" onClick={onClose}>
            {strings.common.close}
          </button>
        </div>
      }
    >
      <p>{t.newCardBody}</p>
      <div className="grownups__qr">{qr && <img src={qr} alt={fmt(t.qrAlt, { name: reader.display_name })} />}</div>
    </Sheet>
  );
}
