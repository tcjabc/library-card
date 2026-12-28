import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from 'idb';
import { addDays, isCalendarDate } from '../../lib/dates';
import { calendarDateIn, deviceTimeZone, isTimeZone } from '../../lib/timezone';
import { fixLowercaseTitle } from '../../lib/text';
import { strings } from '../../strings';
import {
  DEFAULT_LOAN_DAYS,
  DataStoreError,
  HOUSEHOLD_ID,
  MAX_COLLECTION_TITLE,
  MAX_COVER_BYTES,
  MAX_CUSTOM_JOURNEY_NAME,
  MAX_CUSTOM_JOURNEY_STEPS,
  MIN_CUSTOM_JOURNEY_STEPS,
  MAX_EXPECTED_COUNT,
  MAX_NOTE_STICKER,
  MAX_NOTE_TEXT,
  MAX_PAGES,
  MAX_VOLUME,
  bookPages,
  isPageCount,
  NOTE_EVERYONE,
  NOTE_TRIGGERS,
  collectionIdForIsbn,
  STANDARD_JOURNEY_AT,
  customJourneyRef,
  isJourneyTheme,
  noteViewId,
  parseStandardJourneyId,
  standardJourneyId,
  type CustomJourney,
  type CustomJourneyPatch,
  type NoteView,
  type ParentNote,
  type ParentNotePatch,
  type Book,
  type BookKey,
  type Collection,
  type CollectionPatch,
  type DataChangeListener,
  type DataStore,
  type DataTable,
  type HomeItem,
  type Household,
  type Id,
  type Library,
  type LibraryCard,
  type LibraryCardPatch,
  type Loan,
  type NewLibraryCard,
  type ReadEvent,
  type ReadSummary,
  type Reader,
  type ReaderJourney,
  type ReaderKind,
  type ReadHow,
  type MarkReadOptions,
  CONFIRMED_BY_PIN,
  READ_HOWS,
  READER_KINDS,
} from '../DataStore';
import {
  BACKUP_FORMAT,
  BACKUP_TABLES,
  BACKUP_VERSION,
  base64ToBytes,
  bytesToBase64,
  sniffImageType,
  summariseBackup,
  validateBackup,
  type Backup,
  type BackupReadEvent,
  type BackupTables,
} from '../backup';
import { isNoIsbnBookKey, newCardToken, newId, toIso } from '../ids';
import { checkLibraryCardBarcode, cleanLibraryCardLabel } from '../libraryCardRules';
import { hashPin, isValidPin, verifyPin } from '../pin';
import { addToSummary, isConfirmedRead, isRepeatTap, latestEvent, summarize } from '../readRules';
import { setDatabaseUpgradeBlocked } from '../upgradeStatus';

/**
 * Local-only adapter backed by IndexedDB. Data never leaves the device.
 *
 * Schema history:
 *   v1  Phase 1 tables.
 *   v2  reads.household_id (+ index), libraries, covers, meta;
 *       loans.library_id / sticker_barcode / renew_count.
 *   v3  One household per device, id "main". home_items keyed by book key.
 *       reads -> read_events (one per tap) + derived read_summaries.
 *       readers.active_journey_id. Cover photos keyed by SHA-256 in
 *       cover_images (moved from `covers` by a step after the upgrade).
 *   v4  Loan sticker lookups: [library_id, sticker_barcode] plus a
 *       household-wide sticker index replace [household_id, sticker_barcode].
 *       Indexes only; no data changes.
 *   v5  Sync: `records` (sync-core records keyed by wire id "<table>:<id>") and
 *       `outbox` (the latest pending op per [record, field]). Device id, clock,
 *       cursor, last-synced time and sync config are `meta` keys. New stores
 *       only; no data changes. Present for every adapter, used by "sync".
 *   v6  `library_cards` (a reader's library card numbers, for printed cards), indexed by reader,
 *       library and [household, created_at]. New store only.
 *   v7  read_events: [household_id, status] index, for reads waiting for a grown-up (older events
 *       have no status: they are confirmed and stay out of it). Index only.
 *   v8  `collections` (box sets and series), indexed by household and cover; books.collection_id
 *       and books.volume (missing on older rows: none), with a books index by collection.
 *   v9  `parent_notes` (indexed by household and target) and `note_views` (keyed
 *       "<note id>:<reader id>", indexed by note, reader and household). New stores only.
 *   v10 `custom_journeys` (a household's own journeys: a theme at a length of its own), indexed by
 *       household. New store only.
 *   v11 books.pages_found and books.pages_set (missing on older rows: none). A version before this one
 *       kept other devices' counts in its sync records without showing them: copied to its books here.
 */

const DB_NAME = 'library-card';
export const DB_VERSION = 11;

// Highest possible string suffix for compound-key range upper bounds.
const MAX_STRING = '￿';

/** books.cover_url for a photo in cover_images: "cover:<sha256 hex>". */
const COVER_PREFIX = 'cover:';
/** Pre-v3 books.cover_url for a photo in the legacy `covers` store, keyed by ISBN. */
const LEGACY_COVER_PREFIX = 'local-cover:';

const CURRENT_HOUSEHOLD_KEY = 'current_household_id';
const COVERS_REKEYED_KEY = 'covers_rekeyed';

interface CoverImageRecord {
  hash: string;
  blob: Blob;
  saved_at: string;
}

/** Legacy (v2) cover record. Only read by the re-key step. */
interface LegacyCoverRecord {
  isbn: BookKey;
  blob: Blob;
  saved_at: string;
}

/** Legacy (v1/v2) read row. Only exists inside the upgrade transaction. */
interface LegacyRead {
  reader_id: Id;
  household_id?: Id;
  isbn: BookKey;
  read_at: string;
}

interface MetaRecord {
  key: string;
  /** Plain JSON. */
  value: unknown;
}

/** A sync-core record ({ id, fields, ts }) as stored, with its table and parent for indexing. */
export interface StoredRecord {
  id: string;
  fields: Record<string, unknown>;
  ts: Record<string, string>;
  /** The table part of the wire id. */
  t: string;
  /** Wire id of the parent record (a reader's), when the table has one. */
  p?: string;
}

/** The latest op not yet sent for one field of one record. The op id is derived when it is sent. */
export interface OutboxEntry {
  rec: string;
  f: string;
  v: unknown;
  t: string;
  dev: string;
}

interface LibraryCardDB extends DBSchema {
  meta: { key: string; value: MetaRecord };
  households: { key: Id; value: Household };
  readers: {
    key: Id;
    value: Reader;
    indexes: { by_household: Id; by_card_token: string };
  };
  books: {
    key: BookKey;
    value: Book;
    indexes: { by_cover: string; by_collection: Id };
  };
  collections: { key: Id; value: Collection; indexes: { by_household: Id; by_cover: string } };
  parent_notes: { key: Id; value: ParentNote; indexes: { by_household: Id; by_target: Id } };
  note_views: { key: string; value: NoteView; indexes: { by_note: Id; by_reader: Id; by_household: Id } };
  custom_journeys: { key: Id; value: CustomJourney; indexes: { by_household: Id } };
  cover_images: { key: string; value: CoverImageRecord };
  /** Legacy, emptied by the cover re-key step. Deleted at the next schema version. */
  covers: { key: BookKey; value: LegacyCoverRecord };
  home_items: {
    key: BookKey;
    value: HomeItem;
    indexes: { by_household_isbn: [Id, BookKey]; by_household_added: [Id, string] };
  };
  libraries: { key: Id; value: Library; indexes: { by_household: Id } };
  loans: {
    key: Id;
    value: Loan;
    indexes: {
      by_household_borrowed: [Id, string];
      by_reader: Id;
      by_library: Id;
      /** A sticker within one library. Loans without a library or sticker aren't indexed. */
      by_library_sticker: [Id, string];
      /** Any loan with this sticker; callers filter by household and activity. */
      by_sticker: string;
    };
  };
  library_cards: {
    key: Id;
    value: LibraryCard;
    indexes: { by_reader: Id; by_library: Id; by_household_created: [Id, string] };
  };
  /** Legacy, deleted by the v3 upgrade. Typed so the v1/v2 steps can still run. */
  reads: {
    key: [Id, BookKey];
    value: LegacyRead;
    indexes: { by_reader_read_at: [Id, string]; by_household: Id };
  };
  read_events: {
    key: Id;
    value: ReadEvent;
    indexes: {
      by_reader_isbn_read_at: [Id, BookKey, string];
      by_reader_read_at: [Id, string];
      by_household: Id;
      /** Only events with a status (older ones are confirmed and have none). */
      by_household_status: [Id, string];
    };
  };
  read_summaries: {
    key: [Id, BookKey];
    value: ReadSummary;
    indexes: {
      by_reader_first: [Id, string];
      by_reader_last: [Id, string];
      by_household: Id;
    };
  };
  reader_journeys: {
    key: Id;
    value: ReaderJourney;
    indexes: { by_reader_started: [Id, string] };
  };
  records: {
    key: string;
    value: StoredRecord;
    indexes: { by_parent: string };
  };
  outbox: {
    key: [string, string];
    value: OutboxEntry;
    indexes: { by_t: string };
  };
}

export type DB = IDBPDatabase<LibraryCardDB>;
export type { LibraryCardDB };
type AnyTx<Mode extends IDBTransactionMode> = IDBPTransaction<
  LibraryCardDB,
  ArrayLike<StoreNames<LibraryCardDB>>,
  Mode
>;

/**
 * Opens (and if needed upgrades) the database. An upgrade waits while another tab or window holds
 * an older version open: every connection closes itself and reloads on "versionchange" (below),
 * but a tab frozen in the background can't until it comes back. Meanwhile the page says
 * "Updating…" (src/data/upgradeStatus.ts) and carries on by itself once the open goes through.
 */
async function openLibraryDb(name: string): Promise<DB> {
  try {
    return await openDB<LibraryCardDB>(name, DB_VERSION, {
      async upgrade(db, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          db.createObjectStore('households', { keyPath: 'id' });

          const readers = db.createObjectStore('readers', { keyPath: 'id' });
          readers.createIndex('by_household', 'household_id');
          readers.createIndex('by_card_token', 'card_token', { unique: true });

          db.createObjectStore('books', { keyPath: 'isbn' });

          const home = db.createObjectStore('home_items', { keyPath: 'id' });
          home.createIndex('by_household_isbn', ['household_id', 'isbn'], { unique: true });
          home.createIndex('by_household_added', ['household_id', 'added_at']);

          const loans = db.createObjectStore('loans', { keyPath: 'id' });
          loans.createIndex('by_household_borrowed', ['household_id', 'borrowed_at']);
          loans.createIndex('by_reader', 'reader_id');

          const reads = db.createObjectStore('reads', { keyPath: ['reader_id', 'isbn'] });
          reads.createIndex('by_reader_read_at', ['reader_id', 'read_at']);

          const journeys = db.createObjectStore('reader_journeys', { keyPath: 'id' });
          journeys.createIndex('by_reader_started', ['reader_id', 'started_at']);
        }

        if (oldVersion < 2) {
          db.createObjectStore('meta', { keyPath: 'key' });
          db.createObjectStore('covers', { keyPath: 'isbn' });
          const libraries = db.createObjectStore('libraries', { keyPath: 'id' });
          libraries.createIndex('by_household', 'household_id');

          const loans = tx.objectStore('loans');
          loans.createIndex('by_library', 'library_id');
          // Replaced in v4; typed by string because the v4 schema no longer names it.
          loans.createIndex('by_household_sticker' as never, ['household_id', 'sticker_barcode']);
          tx.objectStore('reads').createIndex('by_household', 'household_id');

          if (oldVersion >= 1) await migrateV1Data(tx);
        }

        if (oldVersion < 3) {
          db.createObjectStore('cover_images', { keyPath: 'hash' });
          tx.objectStore('books').createIndex('by_cover', 'cover_url');

          const events = db.createObjectStore('read_events', { keyPath: 'id' });
          events.createIndex('by_reader_isbn_read_at', ['reader_id', 'isbn', 'read_at']);
          events.createIndex('by_reader_read_at', ['reader_id', 'read_at']);
          events.createIndex('by_household', 'household_id');

          const summaries = db.createObjectStore('read_summaries', { keyPath: ['reader_id', 'isbn'] });
          summaries.createIndex('by_reader_first', ['reader_id', 'first_read_at']);
          summaries.createIndex('by_reader_last', ['reader_id', 'last_read_at']);
          summaries.createIndex('by_household', 'household_id');

          if (oldVersion >= 1) await migrateV2Data(tx);
          db.deleteObjectStore('reads');
        }

        if (oldVersion < 4) {
          const loans = tx.objectStore('loans');
          // Typed v4 schema no longer names the old index, so ask by string.
          if (loans.indexNames.contains('by_household_sticker' as never)) loans.deleteIndex('by_household_sticker' as never);
          loans.createIndex('by_library_sticker', ['library_id', 'sticker_barcode']);
          loans.createIndex('by_sticker', 'sticker_barcode');
        }

        if (oldVersion < 5) {
          const records = db.createObjectStore('records', { keyPath: 'id' });
          records.createIndex('by_parent', 'p');
          const outbox = db.createObjectStore('outbox', { keyPath: ['rec', 'f'] });
          outbox.createIndex('by_t', 't');
        }

        if (oldVersion < 6) {
          const cards = db.createObjectStore('library_cards', { keyPath: 'id' });
          cards.createIndex('by_reader', 'reader_id');
          cards.createIndex('by_library', 'library_id');
          cards.createIndex('by_household_created', ['household_id', 'created_at']);
        }

        if (oldVersion < 7) {
          tx.objectStore('read_events').createIndex('by_household_status', ['household_id', 'status']);
        }

        if (oldVersion < 8) {
          const collections = db.createObjectStore('collections', { keyPath: 'id' });
          collections.createIndex('by_household', 'household_id');
          collections.createIndex('by_cover', 'cover_url');
          tx.objectStore('books').createIndex('by_collection', 'collection_id');
        }

        if (oldVersion < 9) {
          const notes = db.createObjectStore('parent_notes', { keyPath: 'id' });
          notes.createIndex('by_household', 'household_id');
          notes.createIndex('by_target', 'target');
          const views = db.createObjectStore('note_views', { keyPath: 'id' });
          views.createIndex('by_note', 'note_id');
          views.createIndex('by_reader', 'reader_id');
          views.createIndex('by_household', 'household_id');
        }

        if (oldVersion < 10) {
          const journeys = db.createObjectStore('custom_journeys', { keyPath: 'id' });
          journeys.createIndex('by_household', 'household_id');
        }

        // Page counts that synced here before this version knew them (records only). Without this the
        // books would look as if they had none, and nothing newer would come to say otherwise.
        if (oldVersion >= 5 && oldVersion < 11) {
          const books = tx.objectStore('books');
          let cursor = await tx.objectStore('records').openCursor(IDBKeyRange.bound('books:', `books:${MAX_STRING}`));
          while (cursor) {
            const { id, fields } = cursor.value;
            const pages = { pages_found: isPageCount(fields.pages_found) ? fields.pages_found : null, pages_set: isPageCount(fields.pages_set) ? fields.pages_set : null };
            const book = pages.pages_found === null && pages.pages_set === null ? undefined : await books.get(id.slice('books:'.length));
            if (book) await books.put({ ...book, ...pages });
            cursor = await cursor.continue();
          }
        }
      },
      blocking(_currentVersion, blockedVersion, event) {
        const conn = event.target as IDBDatabase;
        conn.close();
        // blockedVersion is null when the database is being deleted. Otherwise a
        // newer version of the app opened it in another tab: reload into that version.
        if (blockedVersion !== null) window.location.reload();
      },
      blocked() {
        console.warn('[data/local] Database upgrade waiting for another tab to close.');
        setDatabaseUpgradeBlocked(true);
      },
    });
  } finally {
    setDatabaseUpgradeBlocked(false);
  }
}

/** v1 -> v2 data changes. Runs inside the upgrade transaction. */
async function migrateV1Data(tx: AnyTx<'versionchange'>): Promise<void> {
  // reads.household_id, taken from the reader. Reads whose reader is gone are dropped.
  const readers = tx.objectStore('readers');
  const householdOf = new Map<Id, Id | null>();
  let readCursor = await tx.objectStore('reads').openCursor();
  while (readCursor) {
    const read = readCursor.value;
    if (!read.household_id) {
      let householdId = householdOf.get(read.reader_id);
      if (householdId === undefined) {
        householdId = (await readers.get(read.reader_id))?.household_id ?? null;
        householdOf.set(read.reader_id, householdId);
      }
      if (householdId) await readCursor.update({ ...read, household_id: householdId });
      else await readCursor.delete();
    }
    readCursor = await readCursor.continue();
  }

  let loanCursor = await tx.objectStore('loans').openCursor();
  while (loanCursor) {
    const loan = loanCursor.value as Partial<Loan> & Loan;
    await loanCursor.update({
      ...loan,
      library_id: loan.library_id ?? null,
      sticker_barcode: loan.sticker_barcode ?? null,
      renew_count: loan.renew_count ?? 0,
    });
    loanCursor = await loanCursor.continue();
  }

  // Phase 1 cached Open Library titles as they came, sometimes all lowercase.
  let bookCursor = await tx.objectStore('books').openCursor();
  while (bookCursor) {
    const fixed = fixLowercaseTitle(bookCursor.value.title);
    if (fixed !== bookCursor.value.title) await bookCursor.update({ ...bookCursor.value, title: fixed });
    bookCursor = await bookCursor.continue();
  }
}

/**
 * v2 -> v3 data changes. Runs inside the upgrade transaction (IndexedDB work
 * only; cover hashing needs crypto.subtle and runs after the upgrade).
 */
async function migrateV2Data(tx: AnyTx<'versionchange'>): Promise<void> {
  const meta = tx.objectStore('meta');
  const households = tx.objectStore('households');

  // 1. The current household becomes "main"; references to it follow.
  const storedCurrent = (await meta.get(CURRENT_HOUSEHOLD_KEY))?.value;
  const currentId =
    typeof storedCurrent === 'string' && (await households.getKey(storedCurrent))
      ? storedCurrent
      : (await households.getAllKeys())[0];
  if (currentId && currentId !== HOUSEHOLD_ID) {
    const household = await households.get(currentId);
    if (household) {
      await households.put({ ...household, id: HOUSEHOLD_ID });
      await households.delete(currentId);
    }
  }
  if (currentId) await meta.put({ key: CURRENT_HOUSEHOLD_KEY, value: HOUSEHOLD_ID });
  const remap = (id: Id) => (currentId && id === currentId ? HOUSEHOLD_ID : id);

  // 5. readers.active_journey_id: the latest started, uncompleted journey.
  const active = new Map<Id, ReaderJourney>();
  for (const journey of await tx.objectStore('reader_journeys').getAll()) {
    if (journey.completed_at !== null) continue;
    const current = active.get(journey.reader_id);
    if (!current || journey.started_at > current.started_at) active.set(journey.reader_id, journey);
  }
  const readers = tx.objectStore('readers');
  for (const reader of await readers.getAll()) {
    const legacy = reader as Reader & { active_journey_id?: Id | null };
    await readers.put({
      ...legacy,
      household_id: remap(legacy.household_id),
      active_journey_id: active.get(legacy.id)?.id ?? null,
    });
  }

  // 2. home_items of the household are keyed by their book key.
  const home = tx.objectStore('home_items');
  for (const item of await home.getAll()) {
    const householdId = remap(item.household_id);
    const id = householdId === HOUSEHOLD_ID ? item.isbn : item.id;
    if (id !== item.id) await home.delete(item.id);
    await home.put({ ...item, id, household_id: householdId });
  }

  for (const library of await tx.objectStore('libraries').getAll()) {
    await tx.objectStore('libraries').put({ ...library, household_id: remap(library.household_id) });
  }
  for (const loan of await tx.objectStore('loans').getAll()) {
    await tx.objectStore('loans').put({ ...loan, household_id: remap(loan.household_id) });
  }

  // 3 + 4. Each read becomes one event (original read_at); summaries are built from them.
  const summaries = new Map<string, ReadSummary>();
  const events = tx.objectStore('read_events');
  for (const read of await tx.objectStore('reads').getAll()) {
    if (!read.household_id) continue; // orphaned (reader gone), as dropped in v2
    const event: ReadEvent = {
      id: newId(),
      household_id: remap(read.household_id),
      reader_id: read.reader_id,
      isbn: read.isbn,
      read_at: read.read_at,
      how: null,
      status: 'confirmed',
      confirmed_at: null,
      confirmed_by: null,
    };
    await events.put(event);
    const key = `${event.reader_id}\u0000${event.isbn}`;
    summaries.set(key, addToSummary(summaries.get(key) ?? null, event));
  }
  for (const summary of summaries.values()) await tx.objectStore('read_summaries').put(summary);
}

/** All keys [prefix, *] in a [string, string] compound index. */
function prefixRange(prefix: string, from = ''): IDBKeyRange {
  return IDBKeyRange.bound([prefix, from], [prefix, MAX_STRING]);
}

/** All events of one reader for one book, in read_at order. */
function bookRange(readerId: Id, isbn: BookKey): IDBKeyRange {
  return IDBKeyRange.bound([readerId, isbn, ''], [readerId, isbn, MAX_STRING]);
}

/** Journeys stored before Phase 4 have no abandoned_at. */
function normaliseJourney(journey: ReaderJourney): ReaderJourney {
  return { ...journey, abandoned_at: journey.abandoned_at ?? null };
}

const isActiveJourney = (journey: ReaderJourney | undefined): journey is ReaderJourney =>
  !!journey && journey.completed_at === null && (journey.abandoned_at ?? null) === null;

/** Newest first; the id breaks ties so the order is the same on every device. */
const newestCardFirst = (a: LibraryCard, b: LibraryCard) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);

/** A library card's value (tidied for its format) and label, or "invalid". */
function checkCardFields(input: { value: string; format: string; label?: string | null }): { value: string; label: string | null } {
  const check = checkLibraryCardBarcode(typeof input.value === 'string' ? input.value : '', input.format);
  if (!check.ok) throw new DataStoreError('invalid', `That library card number doesn't fit its barcode type (${check.problem}).`);
  const label = cleanLibraryCardLabel(input.label);
  if (label === 'too_long') throw new DataStoreError('invalid', 'A library card label is at most 100 characters.');
  return { value: check.value, label };
}

/**
 * A stored reader as callers see it: no kind (older rows, records, backups) means a child, and a
 * child without needs_check gets the check. Grown-ups never need one.
 */
function readerOut(row: Reader): Reader;
function readerOut(row: Reader | undefined): Reader | null;
function readerOut(row: Reader | undefined): Reader | null {
  if (!row) return null;
  const kind: ReaderKind = row.kind === 'grown_up' ? 'grown_up' : 'child';
  const needs_check = kind === 'child' && (row.needs_check as unknown) !== false;
  return row.kind === kind && row.needs_check === needs_check ? row : { ...row, kind, needs_check };
}

/** A stored read as callers see it: no status means confirmed; missing fields are null. */
function eventOut(row: ReadEvent): ReadEvent;
function eventOut(row: ReadEvent | undefined): ReadEvent | null;
function eventOut(row: ReadEvent | undefined): ReadEvent | null {
  if (!row) return null;
  return {
    ...row,
    how: row.how === 'self' || row.how === 'help' ? row.how : null,
    status: row.status === 'pending' ? 'pending' : 'confirmed',
    confirmed_at: row.confirmed_at ?? null,
    confirmed_by: row.confirmed_by ?? null,
  };
}

function checkReadHow(how: unknown): ReadHow | null {
  if (how === undefined || how === null) return null;
  if ((READ_HOWS as readonly unknown[]).includes(how)) return how as ReadHow;
  throw new DataStoreError('invalid', 'A read was "self" or "help".');
}

/** "pin", or a grown-up reader in this database. */
async function checkConfirmedBy(tx: ReadTx, confirmedBy: unknown): Promise<string> {
  if (confirmedBy === CONFIRMED_BY_PIN) return CONFIRMED_BY_PIN;
  if (typeof confirmedBy !== 'string' || !confirmedBy) throw new DataStoreError('invalid', 'A read is confirmed with the PIN or by a grown-up.');
  const reader = await tx.objectStore('readers').get(confirmedBy);
  if (!reader) throw notFound('Reader', confirmedBy);
  if (reader.kind !== 'grown_up') throw new DataStoreError('invalid', 'Only a grown-up can confirm a read.');
  return confirmedBy;
}

function checkNeedsCheck(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new DataStoreError('invalid', 'needs_check is true or false.');
  return value;
}

function checkReaderKind(kind: unknown): ReaderKind {
  if ((READER_KINDS as readonly unknown[]).includes(kind)) return kind as ReaderKind;
  throw new DataStoreError('invalid', 'A reader is a "child" or a "grown_up".');
}

function notFound(kind: string, id: string): DataStoreError {
  return new DataStoreError('not_found', `${kind} not found: ${id}`);
}

function isConstraintError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'ConstraintError';
}

/** A timestamp field in a patch: canonical ISO, or "invalid". */
function checkedTimestamp(value: string, field: string): string {
  try {
    return toIso(value);
  } catch {
    throw new DataStoreError('invalid', `${field} must be a date and time, got "${value}".`);
  }
}

/** A sticker in a patch: trimmed, empty means none, at most 200 characters. */
function checkedSticker(value: string | null): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') throw new DataStoreError('invalid', 'sticker_barcode must be text or null.');
  const trimmed = value.trim();
  if (trimmed.length > 200) throw new DataStoreError('invalid', 'sticker_barcode is too long (200 characters at most).');
  return trimmed || null;
}

function checkCalendarDate(value: string | null | undefined, field: string): void {
  if (value != null && !isCalendarDate(value)) {
    throw new DataStoreError('invalid', `${field} must be YYYY-MM-DD, got "${value}".`);
  }
}

/** A collection's title: trimmed, 1–200 characters. */
function checkedCollectionTitle(value: unknown): string {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > MAX_COLLECTION_TITLE) {
    throw new DataStoreError('invalid', `A collection's title is 1–${MAX_COLLECTION_TITLE} characters.`);
  }
  return title;
}

/** A custom journey's theme: one of the built-in journey ids. */
function checkedTheme(value: unknown): CustomJourney['theme'] {
  if (!isJourneyTheme(value)) throw new DataStoreError('invalid', `A custom journey's theme is a built-in journey id, got "${String(value)}".`);
  return value;
}

/** A custom journey's length: a whole number of books, 3–30. */
function checkedCustomSteps(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_CUSTOM_JOURNEY_STEPS || value > MAX_CUSTOM_JOURNEY_STEPS) {
    throw new DataStoreError('invalid', `A custom journey is ${MIN_CUSTOM_JOURNEY_STEPS}–${MAX_CUSTOM_JOURNEY_STEPS} books.`);
  }
  return value;
}

/** A custom journey's name: trimmed, 1–100 characters; missing, null or blank is the default name. */
function checkedCustomName(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new DataStoreError('invalid', "A custom journey's name is text or null.");
  const name = value.trim();
  if (name.length > MAX_CUSTOM_JOURNEY_NAME) throw new DataStoreError('invalid', `A custom journey's name is at most ${MAX_CUSTOM_JOURNEY_NAME} characters.`);
  return name || null;
}

/** A box ISBN: 13 digits, or null. */
function checkedBoxIsbn(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{13}$/.test(value)) throw new DataStoreError('invalid', 'A box ISBN is 13 digits.');
  return value;
}

/** A whole number from 1 to max, or null. */
function checkedCount(value: unknown, max: number, field: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    throw new DataStoreError('invalid', `${field} is a whole number from 1 to ${max}.`);
  }
  return value;
}

/** A note's text: trimmed, 1–500 characters. */
function checkedNoteText(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > MAX_NOTE_TEXT) throw new DataStoreError('invalid', `A note is 1–${MAX_NOTE_TEXT} characters.`);
  return text;
}

/** A note's sticker: one emoji (at most 32 characters), or null. */
function checkedNoteSticker(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > MAX_NOTE_STICKER || /\s/.test(value)) throw new DataStoreError('invalid', 'A sticker is one emoji.');
  return value;
}

function checkedTrigger(value: unknown): ParentNote['trigger'] {
  if (!(NOTE_TRIGGERS as readonly unknown[]).includes(value)) throw new DataStoreError('invalid', `A note shows ${NOTE_TRIGGERS.join(' or ')}.`);
  return value as ParentNote['trigger'];
}

const byPosition = (a: ParentNote, b: ParentNote) => a.position - b.position || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

/** Book rows from before collections have neither field. */
function withMembership(book: Book): Book {
  return { ...book, collection_id: book.collection_id ?? null, volume: book.volume ?? null };
}

/** A note's fields as given (create or patch), checked; the target and author against the readers. */
async function checkedNoteFields(
  tx: IDBPTransaction<LibraryCardDB, ('parent_notes' | 'readers')[], 'readwrite'>,
  input: ParentNotePatch,
): Promise<ParentNotePatch> {
  const out: ParentNotePatch = {};
  if (input.text !== undefined) out.text = checkedNoteText(input.text);
  if (input.sticker !== undefined) out.sticker = checkedNoteSticker(input.sticker);
  if (input.trigger !== undefined) out.trigger = checkedTrigger(input.trigger);
  if (input.target !== undefined) {
    if (input.target !== NOTE_EVERYONE) {
      const reader = await tx.objectStore('readers').get(input.target);
      if (!reader) throw notFound('Reader', input.target);
      if (reader.kind === 'grown_up') throw new DataStoreError('invalid', 'Notes are for children (or everyone).');
    }
    out.target = input.target;
  }
  if (input.author_id !== undefined) {
    if (input.author_id !== null) {
      const author = await tx.objectStore('readers').get(input.author_id);
      if (!author) throw notFound('Reader', input.author_id);
      if (author.kind !== 'grown_up') throw new DataStoreError('invalid', 'A note is written by a grown-up.');
    }
    out.author_id = input.author_id;
  }
  return out;
}

function checkLoanDays(value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new DataStoreError('invalid', `default_loan_days must be a positive whole number, got ${value}.`);
  }
}

async function sha256Hex(blob: Blob): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

export type ReadTx = AnyTx<'readwrite'>;

/** Rebuilds one reader+book summary from its events (deletes it when none are left). */
export async function recomputeSummary(tx: ReadTx, readerId: Id, isbn: BookKey): Promise<ReadSummary | null> {
  const events = await tx.objectStore('read_events').index('by_reader_isbn_read_at').getAll(bookRange(readerId, isbn));
  const summaries = tx.objectStore('read_summaries');
  if (events.length === 0) {
    await summaries.delete([readerId, isbn]);
    return null;
  }
  // Only confirmed reads make a summary: a book with pending reads alone isn't "read" yet.
  const summary = summarize(events);
  if (summary) await summaries.put(summary);
  else await summaries.delete([readerId, isbn]);
  return summary;
}

/**
 * What the local adapter hands the sync layer (src/data/sync/adapter.ts) so it can add its methods.
 * The local adapter itself knows nothing about sync.
 */
export interface StoreInternals {
  /** The database without the sync recording wrapper. */
  rawDb(): Promise<DB>;
  /** Tell this tab's subscribers, and (unless `remote`) other tabs, that tables changed. */
  emit(tables: DataTable[], remote: boolean): void;
  /** Tell other tabs (they hear it as remote). */
  broadcast(tables: DataTable[]): void;
  now(): number;
  revokeAllCoverUrls(): void;
  /**
   * Called with a photo's SHA-256 when a book points at "cover:<hash>" that isn't on this device
   * (sync: it was added on another device). The cover shows as none until the photo is stored.
   */
  onMissingCover(listener: ((hash: string) => void) | null): void;
}

/** Sync hooks: wrap every database handle the adapter uses, then extend the finished store. */
export interface SyncHooks<Extra extends object> {
  wrap(db: DB): DB;
  extend(store: LocalDataStore, internals: StoreInternals): Extra;
}

export interface LocalStoreOptions {
  /** Clock for timestamps and the double-tap guard (tests). */
  now?: () => number;
  /** Tests: stop the cover re-key step after this many photos, as if interrupted. */
  coverStepLimit?: number;
}

/** The local adapter adds a few things for tests and maintenance. Feature code never sees them. */
export interface LocalDataStore extends DataStore {
  close(): Promise<void>;
  /** Resolves once the cover re-key step has run (it starts when the store opens). */
  coverStep: Promise<{ moved: number; remaining: number }>;
  /** Tests only: a second household, which the interface no longer offers. */
  testOnlyAddHousehold(id: Id, name: string): Promise<Household>;
}

export async function createLocalStore(dbName = DB_NAME, options: LocalStoreOptions = {}): Promise<LocalDataStore> {
  return createStoreWith(dbName, options, undefined);
}

/** The local adapter, optionally wrapped and extended by the sync layer. */
export async function createStoreWith<Extra extends object>(
  dbName: string,
  options: LocalStoreOptions,
  hooks: SyncHooks<Extra> | undefined,
): Promise<LocalDataStore & Extra> {
  if (typeof indexedDB === 'undefined') {
    throw new DataStoreError('unavailable', 'IndexedDB is not available in this browser.');
  }
  const now = options.now ?? (() => Date.now());
  const nowIso = () => new Date(now()).toISOString();
  const db = await openLibraryDb(dbName);

  // Some browsers (notably Safari) can close the connection under storage
  // pressure. Reopen lazily rather than failing every subsequent call.
  let conn: Promise<DB> = Promise.resolve(db);
  const watchClose = (d: DB) =>
    d.addEventListener('close', () => {
      conn = openLibraryDb(dbName).then((next) => {
        watchClose(next);
        return next;
      });
    });
  watchClose(db);
  // With sync hooks, every handle the methods below use records writes to synced tables.
  const wrapped = new WeakMap<DB, DB>();
  const getDb = async (): Promise<DB> => {
    const d = await conn;
    if (!hooks) return d;
    let w = wrapped.get(d);
    if (!w) {
      w = hooks.wrap(d);
      wrapped.set(d, w);
    }
    return w;
  };

  // --- Change notifications -------------------------------------------------
  const listeners = new Set<DataChangeListener>();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`${dbName}:changes`) : null;

  const emit = (tables: DataTable[], remote: boolean) => {
    for (const listener of [...listeners]) {
      try {
        listener({ tables, remote });
      } catch (error) {
        console.error('[data/local] subscriber failed', error);
      }
    }
  };
  const changed = (...tables: DataTable[]) => {
    emit(tables, false);
    channel?.postMessage({ tables });
  };
  channel?.addEventListener('message', (event: MessageEvent<{ tables?: DataTable[] }>) => {
    const tables = event.data?.tables ?? [];
    // Another tab may have replaced or moved a cover photo; drop our blob:
    // URLs so the next read creates fresh ones from the stored blobs.
    if (tables.includes('covers')) revokeAllCoverUrls();
    emit(tables, true);
  });

  // --- Cover photos ---------------------------------------------------------
  // One live blob: URL per stored reference ("cover:<hash>" or the legacy
  // "local-cover:<isbn>") for this page. Never persisted.
  const coverUrls = new Map<string, string>();
  let missingCover: ((hash: string) => void) | null = null;
  const revokeCoverUrl = (ref: string) => {
    const url = coverUrls.get(ref);
    if (url) URL.revokeObjectURL(url);
    coverUrls.delete(ref);
  };
  const revokeAllCoverUrls = () => {
    for (const url of coverUrls.values()) URL.revokeObjectURL(url);
    coverUrls.clear();
  };

  const isLocalCoverRef = (ref: string | null | undefined): ref is string =>
    !!ref && (ref.startsWith(COVER_PREFIX) || ref.startsWith(LEGACY_COVER_PREFIX));

  type StartTx = IDBPTransaction<LibraryCardDB, ('readers' | 'reader_journeys')[], 'readwrite'>;

  /**
   * Starting a journey. Stopping the old one, creating the new one and moving the pointer share the
   * caller's one readwrite transaction, which IndexedDB serialises, so the reader always ends up
   * with exactly one active journey.
   */
  const startIn = async (tx: StartTx, readerId: Id, journeyId: string, startedAt?: string) => {
    const reader = await tx.objectStore('readers').get(readerId);
    if (!reader) throw notFound('Reader', readerId);
    const at = startedAt ? toIso(startedAt) : nowIso();
    const current = reader.active_journey_id ? await tx.objectStore('reader_journeys').get(reader.active_journey_id) : undefined;
    if (isActiveJourney(current)) {
      await tx.objectStore('reader_journeys').put({ ...normaliseJourney(current), abandoned_at: at });
    }
    const journey: ReaderJourney = { id: newId(), reader_id: readerId, journey_id: journeyId, started_at: at, completed_at: null, abandoned_at: null };
    await tx.objectStore('reader_journeys').add(journey);
    await tx.objectStore('readers').put({ ...reader, active_journey_id: journey.id });
    return { journey, reader };
  };

  type CoverStores = ('books' | 'cover_images' | 'covers' | 'collections')[];
  type CoverTx = IDBPTransaction<LibraryCardDB, CoverStores, IDBTransactionMode>;
  type CoverWriteTx = IDBPTransaction<LibraryCardDB, CoverStores, 'readwrite'>;

  /** The stored blob for a local cover reference, from either store. */
  const coverBlob = async (tx: CoverTx, ref: string): Promise<Blob | undefined> => {
    if (ref.startsWith(COVER_PREFIX)) return (await tx.objectStore('cover_images').get(ref.slice(COVER_PREFIX.length)))?.blob;
    return (await tx.objectStore('covers').get(ref.slice(LEGACY_COVER_PREFIX.length)))?.blob;
  };

  /** books.cover_url as stored -> URL the UI can render. Accepts both prefixes. */
  const resolveCover = async (tx: CoverTx, book: Book): Promise<Book> =>
    withMembership({ ...book, cover_url: await resolveCoverRef(tx, book.cover_url) });

  /** A collection as stored -> as the UI shows it (its cover photo as a blob: URL). */
  const resolveCollection = async (tx: CoverTx, collection: Collection): Promise<Collection> => ({
    ...collection,
    cover_url: await resolveCoverRef(tx, collection.cover_url),
  });

  /** A stored cover reference -> a URL the UI can render (a photo not on this device yet: null). */
  const resolveCoverRef = async (tx: CoverTx, ref: string | null): Promise<string | null> => {
    if (!isLocalCoverRef(ref)) return ref ?? null;
    let url = coverUrls.get(ref);
    if (!url) {
      const blob = await coverBlob(tx, ref);
      if (blob) {
        url = URL.createObjectURL(blob);
        coverUrls.set(ref, url);
      } else if (missingCover && ref.startsWith(COVER_PREFIX)) {
        try {
          missingCover(ref.slice(COVER_PREFIX.length));
        } catch (error) {
          console.error('[data/local] missing cover listener failed', error);
        }
      }
    }
    return url ?? null;
  };

  /** UI cover URL -> value to store. blob: URLs must be ones this adapter issued. */
  const storableCover = (url: string | null): string | null => {
    if (!url) return null;
    if (url.startsWith('blob:')) {
      for (const [ref, live] of coverUrls) if (live === url) return ref;
      throw new DataStoreError('invalid', 'This cover image is no longer available. Save the photo again.');
    }
    return url;
  };

  /** Deletes a local photo once no book or collection uses it any more. Returns true if one was deleted. */
  const dropUnusedCover = async (tx: CoverWriteTx, ref: string): Promise<boolean> => {
    if ((await tx.objectStore('books').index('by_cover').count(ref)) > 0) return false;
    if ((await tx.objectStore('collections').index('by_cover').count(ref)) > 0) return false;
    if (ref.startsWith(COVER_PREFIX)) await tx.objectStore('cover_images').delete(ref.slice(COVER_PREFIX.length));
    else await tx.objectStore('covers').delete(ref.slice(LEGACY_COVER_PREFIX.length));
    return true;
  };

  /**
   * Moves legacy photos (keyed by ISBN) to cover_images (keyed by SHA-256) and
   * points their books at "cover:<hash>". One transaction per photo, after
   * hashing outside it; a repeat run picks up wherever an interrupted one
   * stopped. The resolver reads both stores meanwhile.
   */
  const rekeyLegacyCovers = async (limit = Infinity): Promise<{ moved: number; remaining: number }> => {
    const d = await getDb();
    if ((await d.get('meta', COVERS_REKEYED_KEY))?.value === true) return { moved: 0, remaining: 0 };
    const legacy = await d.getAll('covers');
    let moved = 0;
    for (const record of legacy) {
      if (moved >= limit) break;
      const hash = await sha256Hex(record.blob);
      const tx = d.transaction(['covers', 'cover_images', 'books'], 'readwrite');
      const oldRef = `${LEGACY_COVER_PREFIX}${record.isbn}`;
      const newRef = `${COVER_PREFIX}${hash}`;
      if (!(await tx.objectStore('cover_images').getKey(hash))) {
        await tx.objectStore('cover_images').put({ hash, blob: record.blob, saved_at: record.saved_at });
      }
      for (const book of await tx.objectStore('books').index('by_cover').getAll(oldRef)) {
        await tx.objectStore('books').put({ ...book, cover_url: newRef });
      }
      await tx.objectStore('covers').delete(record.isbn);
      await tx.done;
      revokeCoverUrl(oldRef);
      moved++;
    }
    const remaining = await d.count('covers');
    if (remaining === 0) await d.put('meta', { key: COVERS_REKEYED_KEY, value: true });
    if (moved > 0) changed('books', 'covers');
    return { moved, remaining };
  };

  const coverStep = rekeyLegacyCovers(options.coverStepLimit).catch((error: unknown) => {
    // Not fatal: legacy covers still resolve, and the next open tries again.
    console.warn('[data/local] cover re-key step failed', error);
    return { moved: 0, remaining: -1 };
  });

  /** The household PIN hash (or none), creating the household if this is the first use. */
  const writePinHash = async (hash: string | null): Promise<void> => {
    await store.getCurrentHousehold();
    const tx = (await getDb()).transaction('households', 'readwrite');
    const household = (await tx.store.get(HOUSEHOLD_ID))!;
    if (household.parent_pin_hash === hash) {
      await tx.done;
      return;
    }
    await tx.store.put({ ...household, parent_pin_hash: hash });
    await tx.done;
    changed('households');
  };

  const store: LocalDataStore = {
    adapterName: 'local',
    coverStep,

    async close() {
      listeners.clear();
      channel?.close();
      revokeAllCoverUrls();
      await coverStep;
      (await conn).close();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    // Household --------------------------------------------------------------
    async getCurrentHousehold() {
      // One readwrite transaction, so concurrent callers (StrictMode, other
      // tabs) can't each create it.
      const tx = (await getDb()).transaction(['meta', 'households'], 'readwrite');
      let household = await tx.objectStore('households').get(HOUSEHOLD_ID);
      let created = false;
      if (!household) {
        household = { id: HOUSEHOLD_ID, name: strings.data.defaultHouseholdName, parent_pin_hash: null, time_zone: null };
        await tx.objectStore('households').add(household);
        await tx.objectStore('meta').put({ key: CURRENT_HOUSEHOLD_KEY, value: HOUSEHOLD_ID });
        created = true;
      }
      await tx.done;
      if (created) changed('households');
      return household;
    },

    async getHousehold(id) {
      return (await (await getDb()).get('households', id)) ?? null;
    },

    async setHouseholdPin(pin) {
      if (!isValidPin(pin)) throw new DataStoreError('invalid', 'A PIN is 4 to 6 digits.');
      // Hash first: the transaction mustn't wait on it.
      const hash = await hashPin(pin);
      await writePinHash(hash);
    },

    async verifyHouseholdPin(pin) {
      const household = await (await getDb()).get('households', HOUSEHOLD_ID);
      if (!household?.parent_pin_hash || !isValidPin(pin)) return false;
      return verifyPin(pin, household.parent_pin_hash);
    },

    async clearHouseholdPin() {
      await writePinHash(null);
    },

    async updateHousehold(id, patch) {
      if ('parent_pin_hash' in patch) {
        throw new DataStoreError('invalid', 'Use setHouseholdPin or clearHouseholdPin to change the PIN.');
      }
      const tx = (await getDb()).transaction('households', 'readwrite');
      const existing = await tx.store.get(id);
      if (!existing) throw notFound('Household', id);
      const next: Household = { ...existing, ...patch, id };
      if (patch.time_zone !== undefined && patch.time_zone !== null && !isTimeZone(patch.time_zone)) {
        throw new DataStoreError('invalid', `"${patch.time_zone}" is not a time zone.`);
      }
      if (patch.name !== undefined) {
        next.name = patch.name.trim();
        if (!next.name) throw new DataStoreError('invalid', 'The household name must not be empty.');
      }
      await tx.store.put(next);
      await tx.done;
      changed('households');
      return next;
    },

    async testOnlyAddHousehold(id, name) {
      const household: Household = { id, name, parent_pin_hash: null, time_zone: null };
      await (await getDb()).put('households', household);
      changed('households');
      return household;
    },

    // Readers ---------------------------------------------------------------
    async createReader(input) {
      const d = await getDb();
      if (!(await d.getKey('households', input.household_id))) {
        throw notFound('Household', input.household_id);
      }
      const reader: Reader = {
        id: newId(),
        household_id: input.household_id,
        display_name: input.display_name,
        kind: checkReaderKind(input.kind ?? 'child'),
        needs_check: false,
        avatar: input.avatar,
        card_token: input.card_token ?? newCardToken(),
        active_journey_id: null,
      };
      reader.needs_check = reader.kind === 'child' && checkNeedsCheck(input.needs_check ?? true);
      try {
        await d.add('readers', reader);
      } catch (error) {
        if (isConstraintError(error)) throw new DataStoreError('conflict', 'card_token is already in use.');
        throw error;
      }
      changed('readers');
      return reader;
    },

    async getReader(id) {
      return readerOut(await (await getDb()).get('readers', id));
    },

    async getReaderByCardToken(token) {
      if (!token) return null;
      return readerOut(await (await getDb()).getFromIndex('readers', 'by_card_token', token));
    },

    async listReaders(householdId) {
      const readers = await (await getDb()).getAllFromIndex('readers', 'by_household', householdId);
      return readers.map((r) => readerOut(r)).sort((a, b) => a.display_name.localeCompare(b.display_name));
    },

    async updateReader(id, patch) {
      const tx = (await getDb()).transaction('readers', 'readwrite');
      const existing = await tx.store.get(id);
      if (!existing) throw notFound('Reader', id);
      const next: Reader = {
        ...readerOut(existing),
        display_name: patch.display_name ?? existing.display_name,
        avatar: patch.avatar ?? existing.avatar,
      };
      if (patch.kind !== undefined) next.kind = checkReaderKind(patch.kind);
      if (patch.needs_check !== undefined) next.needs_check = checkNeedsCheck(patch.needs_check);
      // A child keeps their setting; a grown-up never needs a check.
      next.needs_check = next.kind === 'child' && next.needs_check;
      await tx.store.put(next);
      await tx.done;
      changed('readers');
      return next;
    },

    async rotateCardToken(readerId) {
      // A 128-bit collision is practically impossible, but retry rather than fail.
      for (let attempt = 0; attempt < 3; attempt++) {
        const tx = (await getDb()).transaction('readers', 'readwrite');
        const existing = await tx.store.get(readerId);
        if (!existing) throw notFound('Reader', readerId);
        const next: Reader = { ...readerOut(existing), card_token: newCardToken() };
        try {
          await tx.store.put(next);
          await tx.done;
          changed('readers');
          return next;
        } catch (error) {
          if (!isConstraintError(error)) throw error;
        }
      }
      throw new DataStoreError('conflict', 'Could not issue a unique card token.');
    },

    async deleteReader(id) {
      const tx = (await getDb()).transaction(
        ['readers', 'loans', 'read_events', 'read_summaries', 'reader_journeys', 'library_cards', 'parent_notes', 'note_views'],
        'readwrite',
      );
      if (!(await tx.objectStore('readers').get(id))) throw notFound('Reader', id);
      const loans = await tx.objectStore('loans').index('by_reader').getAll(id);
      if (loans.some((loan) => loan.returned_at === null)) {
        throw new DataStoreError('blocked', 'This reader still has library books out. Return or delete those loans first.');
      }
      // One delete per child row, so every delete can later be replayed as a
      // single-record change.
      for (const key of await tx.objectStore('read_events').index('by_reader_read_at').getAllKeys(prefixRange(id))) {
        await tx.objectStore('read_events').delete(key);
      }
      for (const key of await tx.objectStore('read_summaries').getAllKeys(prefixRange(id))) {
        await tx.objectStore('read_summaries').delete(key);
      }
      for (const loan of loans) await tx.objectStore('loans').delete(loan.id);
      for (const key of await tx.objectStore('reader_journeys').index('by_reader_started').getAllKeys(prefixRange(id))) {
        await tx.objectStore('reader_journeys').delete(key);
      }
      for (const key of await tx.objectStore('library_cards').index('by_reader').getAllKeys(id)) {
        await tx.objectStore('library_cards').delete(key);
      }
      // The notes written only for them, everyone's records of seeing those, and their own.
      for (const noteId of await tx.objectStore('parent_notes').index('by_target').getAllKeys(id)) {
        for (const key of await tx.objectStore('note_views').index('by_note').getAllKeys(noteId)) await tx.objectStore('note_views').delete(key);
        await tx.objectStore('parent_notes').delete(noteId);
      }
      for (const key of await tx.objectStore('note_views').index('by_reader').getAllKeys(id)) {
        await tx.objectStore('note_views').delete(key);
      }
      await tx.objectStore('readers').delete(id);
      await tx.done;
      changed('readers', 'loans', 'read_events', 'reader_journeys', 'library_cards', 'parent_notes', 'note_views');
    },

    async previewDeleteReader(id) {
      const tx = (await getDb()).transaction(['readers', 'loans', 'read_events', 'read_summaries', 'reader_journeys', 'library_cards', 'parent_notes']);
      if (!(await tx.objectStore('readers').getKey(id))) throw notFound('Reader', id);
      const loans = await tx.objectStore('loans').index('by_reader').getAll(id);
      const preview = {
        readEvents: await tx.objectStore('read_events').index('by_reader_read_at').count(prefixRange(id)),
        booksRead: await tx.objectStore('read_summaries').count(prefixRange(id)),
        journeys: await tx.objectStore('reader_journeys').index('by_reader_started').count(prefixRange(id)),
        returnedLoans: loans.filter((loan) => loan.returned_at !== null).length,
        activeLoans: loans.filter((loan) => loan.returned_at === null).length,
        libraryCards: await tx.objectStore('library_cards').index('by_reader').count(id),
        notes: await tx.objectStore('parent_notes').index('by_target').count(id),
      };
      await tx.done;
      return preview;
    },

    // Books -----------------------------------------------------------------
    async getBook(isbn) {
      const tx = (await getDb()).transaction(['books', 'cover_images', 'covers']);
      const book = await tx.objectStore('books').get(isbn);
      const resolved = book ? await resolveCover(tx, book) : null;
      await tx.done;
      return resolved;
    },

    async getBooks(isbns) {
      const tx = (await getDb()).transaction(['books', 'cover_images', 'covers']);
      const books = (await Promise.all(isbns.map((isbn) => tx.objectStore('books').get(isbn)))).filter(
        (book): book is Book => book !== undefined,
      );
      const resolved: Book[] = [];
      for (const book of books) resolved.push(await resolveCover(tx, book));
      await tx.done;
      return resolved;
    },

    async putBook(book) {
      const tx = (await getDb()).transaction(['books', 'cover_images', 'covers', 'collections'], 'readwrite');
      const before = await tx.objectStore('books').get(book.isbn);
      const previous = before?.cover_url ?? null;
      const stored: Book = {
        isbn: book.isbn,
        title: book.title,
        authors: [...book.authors],
        cover_url: storableCover(book.cover_url ?? null),
        source: book.source,
        // Membership changes only through setBookCollection / clearBookCollection.
        collection_id: before?.collection_id ?? null,
        volume: before?.volume ?? null,
        // Page counts only through savePagesFound and setBookPages (a book not saved before brings its own).
        pages_found: (before ?? book).pages_found ?? null,
        pages_set: (before ?? book).pages_set ?? null,
      };
      await tx.objectStore('books').put(stored);
      // Drop the old photo if no book uses it any more.
      let droppedRef: string | null = null;
      if (isLocalCoverRef(previous) && previous !== stored.cover_url && (await dropUnusedCover(tx, previous))) {
        droppedRef = previous;
      }
      const resolved = await resolveCover(tx, stored);
      await tx.done;
      if (droppedRef) {
        revokeCoverUrl(droppedRef);
        changed('books', 'covers');
      } else {
        changed('books');
      }
      return resolved;
    },

    async savePagesFound(entries) {
      const tx = (await getDb()).transaction('books', 'readwrite');
      let saved = 0;
      for (const { isbn, pages } of entries) {
        if (!isPageCount(pages)) continue;
        const book = await tx.store.get(isbn);
        if (!book || (book.pages_found ?? null) !== null) continue;
        await tx.store.put({ ...book, pages_found: pages });
        saved++;
      }
      await tx.done;
      if (saved > 0) changed('books');
      return saved;
    },

    async setBookPages(isbn, pages) {
      if (pages !== null && !isPageCount(pages)) throw new DataStoreError('invalid', `A page count is a whole number, 1–${MAX_PAGES}.`);
      const tx = (await getDb()).transaction(['books', 'cover_images', 'covers'], 'readwrite');
      const book = await tx.objectStore('books').get(isbn);
      if (!book) throw notFound('Book', isbn);
      const next: Book = { ...book, pages_set: pages };
      await tx.objectStore('books').put(next);
      const resolved = await resolveCover(tx, next);
      await tx.done;
      changed('books');
      return resolved;
    },

    async listBooksWithoutPages(householdId) {
      const tx = (await getDb()).transaction(['home_items', 'loans', 'read_events', 'books']);
      const [home, loans, reads, books] = await Promise.all([
        tx.objectStore('home_items').getAll(),
        tx.objectStore('loans').getAll(),
        tx.objectStore('read_events').getAll(),
        tx.objectStore('books').getAll(),
      ]);
      await tx.done;
      const latest = new Map<string, string>();
      const saw = (row: { household_id: string; isbn: string }, at: string) => {
        if (row.household_id === householdId && at > (latest.get(row.isbn) ?? '')) latest.set(row.isbn, at);
      };
      home.forEach((h) => saw(h, h.added_at));
      loans.forEach((l) => saw(l, l.borrowed_at));
      reads.forEach((r) => saw(r, r.read_at));
      return books
        .filter((b) => latest.has(b.isbn) && !isNoIsbnBookKey(b.isbn) && bookPages(b) === null)
        .map((b) => ({ isbn: b.isbn, at: latest.get(b.isbn)! }))
        .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.isbn < b.isbn ? -1 : 1));
    },

    async isCoverPhotoMissing(isbn) {
      const tx = (await getDb()).transaction(['books', 'cover_images', 'covers']);
      const ref = (await tx.objectStore('books').get(isbn))?.cover_url;
      const missing = isLocalCoverRef(ref) && !(await coverBlob(tx, ref));
      await tx.done;
      return missing;
    },

    async saveCoverImage(image) {
      if (!(image instanceof Blob) || image.size === 0) {
        throw new DataStoreError('invalid', 'Cover image is empty.');
      }
      if (image.size > MAX_COVER_BYTES) {
        throw new DataStoreError('invalid', `Cover image is larger than ${MAX_COVER_BYTES} bytes.`);
      }
      const hash = await sha256Hex(image);
      const ref = `${COVER_PREFIX}${hash}`;
      const d = await getDb();
      if (!(await d.getKey('cover_images', hash))) {
        await d.put('cover_images', { hash, blob: image, saved_at: nowIso() });
      }
      let url = coverUrls.get(ref);
      if (!url) {
        url = URL.createObjectURL(image);
        coverUrls.set(ref, url);
      }
      changed('covers');
      return url;
    },

    // Collections -----------------------------------------------------------
    async createCollection(input) {
      const isbn = checkedBoxIsbn(input.isbn);
      const collection: Collection = {
        id: isbn ? collectionIdForIsbn(isbn) : newId(),
        household_id: input.household_id,
        title: checkedCollectionTitle(input.title),
        cover_url: storableCover(input.cover_url ?? null),
        isbn,
        expected_count: checkedCount(input.expected_count, MAX_EXPECTED_COUNT, 'expected_count'),
      };
      const tx = (await getDb()).transaction(['collections', 'cover_images', 'covers', 'books'], 'readwrite');
      if (await tx.objectStore('collections').getKey(collection.id)) {
        throw new DataStoreError('conflict', `There is already a collection for the box ISBN ${isbn}.`);
      }
      await tx.objectStore('collections').add(collection);
      const resolved = await resolveCollection(tx as unknown as CoverTx, collection);
      await tx.done;
      changed('collections');
      return resolved;
    },

    async createCustomJourney(input) {
      const journey: CustomJourney = {
        id: newId(),
        household_id: input.household_id,
        theme: checkedTheme(input.theme),
        steps: checkedCustomSteps(input.steps),
        name: checkedCustomName(input.name),
        created_at: nowIso(),
        archived_at: null,
      };
      await (await getDb()).add('custom_journeys', journey);
      changed('custom_journeys');
      return journey;
    },

    async getCustomJourney(id) {
      return (await (await getDb()).get('custom_journeys', id)) ?? null;
    },

    async listCustomJourneys(householdId, options = {}) {
      const rows = await (await getDb()).getAllFromIndex('custom_journeys', 'by_household', householdId);
      return rows
        .filter((j) => options.includeArchived || j.archived_at === null)
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    },

    async updateCustomJourney(id, patch: CustomJourneyPatch) {
      const tx = (await getDb()).transaction('custom_journeys', 'readwrite');
      const existing = await tx.store.get(id);
      if (!existing) throw notFound('Custom journey', id);
      if (parseStandardJourneyId(id)) throw new DataStoreError('invalid', "A built-in journey's length is fixed once it's started.");
      const theme = (patch as { theme?: unknown }).theme;
      if (theme !== undefined && theme !== existing.theme) throw new DataStoreError('invalid', 'A custom journey keeps the theme it was made with.');
      const steps = patch.steps === undefined ? existing.steps : checkedCustomSteps(patch.steps);
      if (steps < existing.steps) throw new DataStoreError('invalid', `A custom journey can be made longer, not shorter (it is ${existing.steps} books).`);
      const next: CustomJourney = { ...existing, steps, name: patch.name === undefined ? existing.name : checkedCustomName(patch.name) };
      await tx.store.put(next);
      await tx.done;
      changed('custom_journeys');
      return next;
    },

    async archiveCustomJourney(id, archivedAt) {
      const tx = (await getDb()).transaction('custom_journeys', 'readwrite');
      const existing = await tx.store.get(id);
      if (!existing) throw notFound('Custom journey', id);
      if (existing.archived_at !== null) {
        await tx.done;
        return existing;
      }
      const next: CustomJourney = { ...existing, archived_at: archivedAt === undefined ? nowIso() : checkedTimestamp(archivedAt, 'archived_at') };
      await tx.store.put(next);
      await tx.done;
      changed('custom_journeys');
      return next;
    },

    async getCollection(id) {
      const tx = (await getDb()).transaction(['collections', 'cover_images', 'covers', 'books']);
      const row = await tx.objectStore('collections').get(id);
      const resolved = row ? await resolveCollection(tx as unknown as CoverTx, row) : null;
      await tx.done;
      return resolved;
    },

    async listCollections(householdId) {
      const tx = (await getDb()).transaction(['collections', 'cover_images', 'covers', 'books']);
      const rows = await tx.objectStore('collections').index('by_household').getAll(householdId);
      const out: Collection[] = [];
      for (const row of rows) out.push(await resolveCollection(tx as unknown as CoverTx, row));
      await tx.done;
      return out.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
    },

    async updateCollection(id, patch: CollectionPatch) {
      const tx = (await getDb()).transaction(['collections', 'books', 'cover_images', 'covers'], 'readwrite');
      const existing = await tx.objectStore('collections').get(id);
      if (!existing) throw notFound('Collection', id);
      const next: Collection = {
        ...existing,
        title: patch.title === undefined ? existing.title : checkedCollectionTitle(patch.title),
        cover_url: patch.cover_url === undefined ? existing.cover_url : storableCover(patch.cover_url),
        isbn: patch.isbn === undefined ? existing.isbn : checkedBoxIsbn(patch.isbn),
        expected_count:
          patch.expected_count === undefined ? existing.expected_count : checkedCount(patch.expected_count, MAX_EXPECTED_COUNT, 'expected_count'),
      };
      await tx.objectStore('collections').put(next);
      // A photo the box no longer uses goes, unless a book uses it.
      let dropped: string | null = null;
      if (isLocalCoverRef(existing.cover_url) && existing.cover_url !== next.cover_url && (await dropUnusedCover(tx, existing.cover_url))) {
        dropped = existing.cover_url;
      }
      const resolved = await resolveCollection(tx as unknown as CoverTx, next);
      await tx.done;
      if (dropped) revokeCoverUrl(dropped);
      changed(...(dropped ? (['collections', 'covers'] as const) : (['collections'] as const)));
      return resolved;
    },

    async deleteCollection(id) {
      const tx = (await getDb()).transaction(['collections', 'books', 'cover_images', 'covers'], 'readwrite');
      const existing = await tx.objectStore('collections').get(id);
      // Its books stay, out of any collection.
      for (const book of await tx.objectStore('books').index('by_collection').getAll(id)) {
        await tx.objectStore('books').put({ ...book, collection_id: null, volume: null });
      }
      await tx.objectStore('collections').delete(id);
      let dropped: string | null = null;
      if (isLocalCoverRef(existing?.cover_url) && (await dropUnusedCover(tx, existing.cover_url))) dropped = existing.cover_url;
      await tx.done;
      if (dropped) revokeCoverUrl(dropped);
      changed('collections', 'books', ...(dropped ? (['covers'] as const) : []));
    },

    async setBookCollection(isbn, collectionId, volume) {
      const number = checkedCount(volume, MAX_VOLUME, 'volume');
      const tx = (await getDb()).transaction(['books', 'collections', 'cover_images', 'covers'], 'readwrite');
      const book = await tx.objectStore('books').get(isbn);
      if (!book) throw notFound('Book', isbn);
      if (!(await tx.objectStore('collections').getKey(collectionId))) throw notFound('Collection', collectionId);
      const next: Book = { ...book, collection_id: collectionId, volume: number };
      await tx.objectStore('books').put(next);
      const resolved = await resolveCover(tx as unknown as CoverTx, next);
      await tx.done;
      changed('books');
      return resolved;
    },

    async setBooksCollection(collectionId, entries) {
      // Check everything before writing anything.
      const numbers = entries.map((e) => checkedCount(e.volume ?? null, MAX_VOLUME, 'volume'));
      const keys = entries.map((e) => e.isbn);
      if (new Set(keys).size !== keys.length) throw new DataStoreError('invalid', 'A book is listed more than once.');
      // One transaction for the lot (as deleteCollection), so the set fills in one go.
      const tx = (await getDb()).transaction(['books', 'collections', 'home_items'], 'readwrite');
      const collection = await tx.objectStore('collections').get(collectionId);
      if (!collection) throw notFound('Collection', collectionId);
      const books = tx.objectStore('books');
      const home = tx.objectStore('home_items');
      let added = 0;
      let homed = 0;
      for (const [i, isbn] of keys.entries()) {
        const book = await books.get(isbn);
        if (!book) continue; // gone (deleted, or never here): skipped
        if (book.collection_id !== collectionId || (book.volume ?? null) !== numbers[i]) {
          await books.put({ ...book, collection_id: collectionId, volume: numbers[i] });
        }
        added++;
        // At Home too, as a set's books always are (a borrowed book would leave the set off the shelf).
        if (!(await home.index('by_household_isbn').get([collection.household_id, isbn]))) {
          await home.add({ id: isbn, household_id: collection.household_id, isbn, added_at: nowIso() });
          homed++;
        }
      }
      await tx.done;
      if (added > 0) changed(...(homed > 0 ? (['books', 'home_items'] as const) : (['books'] as const)));
      return added;
    },

    async clearBookCollection(isbn) {
      const tx = (await getDb()).transaction(['books', 'collections', 'cover_images', 'covers'], 'readwrite');
      const book = await tx.objectStore('books').get(isbn);
      if (!book) throw notFound('Book', isbn);
      const next: Book = { ...book, collection_id: null, volume: null };
      await tx.objectStore('books').put(next);
      const resolved = await resolveCover(tx as unknown as CoverTx, next);
      await tx.done;
      changed('books');
      return resolved;
    },

    async listCollectionBooks(collectionId) {
      const tx = (await getDb()).transaction(['books', 'collections', 'cover_images', 'covers']);
      const rows = await tx.objectStore('books').index('by_collection').getAll(collectionId);
      const out: Book[] = [];
      for (const row of rows) out.push(await resolveCover(tx as unknown as CoverTx, row));
      await tx.done;
      return out.sort((a, b) => (a.volume ?? Infinity) - (b.volume ?? Infinity) || a.isbn.localeCompare(b.isbn));
    },

    // Parent notes ----------------------------------------------------------
    async listNotes(householdId) {
      const notes = await (await getDb()).getAllFromIndex('parent_notes', 'by_household', householdId);
      return notes.sort(byPosition);
    },

    async createNote(input) {
      const tx = (await getDb()).transaction(['parent_notes', 'readers'], 'readwrite');
      const fields = await checkedNoteFields(tx, input);
      let position = input.position;
      if (position === undefined) {
        const notes = await tx.objectStore('parent_notes').index('by_household').getAll(input.household_id);
        position = notes.reduce((max, n) => Math.max(max, n.position), 0) + 1;
      } else if (!Number.isFinite(position)) {
        throw new DataStoreError('invalid', 'A note’s position is a number.');
      }
      const note: ParentNote = {
        id: newId(),
        household_id: input.household_id,
        author_id: fields.author_id ?? null,
        target: fields.target!,
        trigger: fields.trigger!,
        text: fields.text!,
        sticker: fields.sticker ?? null,
        position,
        created_at: nowIso(),
      };
      await tx.objectStore('parent_notes').add(note);
      await tx.done;
      changed('parent_notes');
      return note;
    },

    async updateNote(id, patch: ParentNotePatch) {
      const tx = (await getDb()).transaction(['parent_notes', 'readers'], 'readwrite');
      const existing = await tx.objectStore('parent_notes').get(id);
      if (!existing) throw notFound('Note', id);
      const fields = await checkedNoteFields(tx, patch);
      const next: ParentNote = { ...existing, ...fields, id, household_id: existing.household_id };
      await tx.objectStore('parent_notes').put(next);
      await tx.done;
      changed('parent_notes');
      return next;
    },

    async deleteNote(id) {
      const tx = (await getDb()).transaction(['parent_notes', 'note_views'], 'readwrite');
      for (const key of await tx.objectStore('note_views').index('by_note').getAllKeys(id)) await tx.objectStore('note_views').delete(key);
      await tx.objectStore('parent_notes').delete(id);
      await tx.done;
      changed('parent_notes', 'note_views');
    },

    async reorderNotes(householdId, ids) {
      const tx = (await getDb()).transaction('parent_notes', 'readwrite');
      const notes = (await tx.store.index('by_household').getAll(householdId)).sort(byPosition);
      const first = ids.map((id) => notes.find((n) => n.id === id)).filter((n): n is ParentNote => !!n);
      const ordered = [...first, ...notes.filter((n) => !first.includes(n))];
      const out: ParentNote[] = [];
      for (const [i, note] of ordered.entries()) {
        const next = note.position === i + 1 ? note : { ...note, position: i + 1 };
        if (next !== note) await tx.store.put(next); // only the moved ones are written
        out.push(next);
      }
      await tx.done;
      changed('parent_notes');
      return out;
    },

    async listNotesForReader(readerId) {
      const tx = (await getDb()).transaction(['readers', 'parent_notes', 'note_views']);
      const reader = await tx.objectStore('readers').get(readerId);
      if (!reader) {
        await tx.done;
        return [];
      }
      const notes = (await tx.objectStore('parent_notes').index('by_household').getAll(reader.household_id))
        .filter((n) => n.target === readerId || n.target === NOTE_EVERYONE)
        .sort(byPosition);
      const views = new Map((await tx.objectStore('note_views').index('by_reader').getAll(readerId)).map((v) => [v.note_id, v.seen_at]));
      await tx.done;
      return notes.map((note) => ({ note, seen_at: views.get(note.id) ?? null }));
    },

    async listNoteViews(householdId) {
      return (await getDb()).getAllFromIndex('note_views', 'by_household', householdId);
    },

    async markNoteSeen(noteId, readerId, seenAt) {
      const tx = (await getDb()).transaction(['parent_notes', 'readers', 'note_views'], 'readwrite');
      const note = await tx.objectStore('parent_notes').get(noteId);
      if (!note) throw notFound('Note', noteId);
      if (!(await tx.objectStore('readers').getKey(readerId))) throw notFound('Reader', readerId);
      const id = noteViewId(noteId, readerId);
      const existing = await tx.objectStore('note_views').get(id);
      if (existing) {
        await tx.done;
        return existing;
      }
      const view: NoteView = { id, household_id: note.household_id, note_id: noteId, reader_id: readerId, seen_at: seenAt ? toIso(seenAt) : nowIso() };
      await tx.objectStore('note_views').put(view);
      await tx.done;
      changed('note_views');
      return view;
    },

    async showAgain(noteId, readerId) {
      await (await getDb()).delete('note_views', noteViewId(noteId, readerId));
      changed('note_views');
    },

    // Home library ----------------------------------------------------------
    async addHomeItem(householdId, isbn) {
      const tx = (await getDb()).transaction('home_items', 'readwrite');
      const existing = await tx.store.index('by_household_isbn').get([householdId, isbn]);
      if (existing) {
        await tx.done;
        return existing;
      }
      const item: HomeItem = { id: isbn, household_id: householdId, isbn, added_at: nowIso() };
      await tx.store.add(item);
      await tx.done;
      changed('home_items');
      return item;
    },

    async getHomeItem(householdId, isbn) {
      return (await (await getDb()).getFromIndex('home_items', 'by_household_isbn', [householdId, isbn])) ?? null;
    },

    async listHomeItems(householdId) {
      const items = await (await getDb()).getAllFromIndex('home_items', 'by_household_added', prefixRange(householdId));
      return items.reverse();
    },

    async removeHomeItem(id) {
      await (await getDb()).delete('home_items', id);
      changed('home_items');
    },

    // Libraries -------------------------------------------------------------
    async createLibrary(input) {
      const library: Library = {
        id: newId(),
        household_id: input.household_id,
        name: input.name,
        search_url_template: input.search_url_template ?? null,
        homepage_url: input.homepage_url ?? null,
        default_loan_days: input.default_loan_days ?? DEFAULT_LOAN_DAYS,
        sticker_prefix: input.sticker_prefix ?? null,
      };
      checkLoanDays(library.default_loan_days);
      await (await getDb()).add('libraries', library);
      changed('libraries');
      return library;
    },

    async getLibrary(id) {
      return (await (await getDb()).get('libraries', id)) ?? null;
    },

    async listLibraries(householdId) {
      const libraries = await (await getDb()).getAllFromIndex('libraries', 'by_household', householdId);
      return libraries.sort((a, b) => a.name.localeCompare(b.name));
    },

    async updateLibrary(id, patch) {
      if (patch.default_loan_days !== undefined) checkLoanDays(patch.default_loan_days);
      const tx = (await getDb()).transaction('libraries', 'readwrite');
      const existing = await tx.store.get(id);
      if (!existing) throw notFound('Library', id);
      const next: Library = { ...existing, ...patch, id, household_id: existing.household_id };
      await tx.store.put(next);
      await tx.done;
      changed('libraries');
      return next;
    },

    async deleteLibrary(id) {
      const tx = (await getDb()).transaction(['libraries', 'loans', 'library_cards'], 'readwrite');
      const library = await tx.objectStore('libraries').get(id);
      const loans = await tx.objectStore('loans').index('by_library').getAll(id);
      for (const loan of loans) {
        await tx.objectStore('loans').put({
          ...loan,
          library_id: null,
          library_name: library?.name ?? loan.library_name ?? null,
        });
      }
      // Cards keep their number and show the library's name from now on.
      for (const card of await tx.objectStore('library_cards').index('by_library').getAll(id)) {
        await tx.objectStore('library_cards').put({ ...card, library_id: null, library_name: library?.name ?? card.library_name });
      }
      await tx.objectStore('libraries').delete(id);
      await tx.done;
      changed('libraries', 'loans', 'library_cards');
    },

    // Library card barcodes -------------------------------------------------
    async addLibraryCard(input: NewLibraryCard) {
      const fields = checkCardFields(input);
      const tx = (await getDb()).transaction(['readers', 'libraries', 'library_cards'], 'readwrite');
      if (!(await tx.objectStore('readers').getKey(input.reader_id))) throw notFound('Reader', input.reader_id);
      const libraryId = input.library_id ?? null;
      const library = libraryId ? await tx.objectStore('libraries').get(libraryId) : undefined;
      if (libraryId && !library) throw notFound('Library', libraryId);
      const card: LibraryCard = {
        id: newId(),
        household_id: input.household_id,
        reader_id: input.reader_id,
        library_id: libraryId,
        library_name: library?.name ?? null,
        value: fields.value,
        format: input.format,
        label: fields.label,
        created_at: nowIso(),
      };
      await tx.objectStore('library_cards').add(card);
      await tx.done;
      changed('library_cards');
      return card;
    },

    async getLibraryCard(id) {
      return (await (await getDb()).get('library_cards', id)) ?? null;
    },

    async listLibraryCards(readerId) {
      const cards = await (await getDb()).getAllFromIndex('library_cards', 'by_reader', readerId);
      return cards.sort(newestCardFirst);
    },

    async listHouseholdLibraryCards(householdId) {
      const cards = await (await getDb()).getAllFromIndex('library_cards', 'by_household_created', prefixRange(householdId));
      return cards.sort(newestCardFirst);
    },

    async updateLibraryCard(id, patch: LibraryCardPatch) {
      const tx = (await getDb()).transaction(['libraries', 'library_cards'], 'readwrite');
      const existing = await tx.objectStore('library_cards').get(id);
      if (!existing) throw notFound('Library card', id);
      const format = patch.format ?? existing.format;
      const fields = checkCardFields({
        value: patch.value ?? existing.value,
        format,
        label: patch.label === undefined ? existing.label : patch.label,
      });
      const next: LibraryCard = { ...existing, format, value: fields.value, label: fields.label };
      if (patch.library_id !== undefined && patch.library_id !== existing.library_id) {
        const library = patch.library_id ? await tx.objectStore('libraries').get(patch.library_id) : undefined;
        if (patch.library_id && !library) throw notFound('Library', patch.library_id);
        next.library_id = patch.library_id;
        next.library_name = library?.name ?? null;
      }
      await tx.objectStore('library_cards').put(next);
      await tx.done;
      changed('library_cards');
      return next;
    },

    async deleteLibraryCard(id) {
      await (await getDb()).delete('library_cards', id);
      changed('library_cards');
    },

    async copyLibraryCardToReaders(id, readerIds) {
      const tx = (await getDb()).transaction(['readers', 'library_cards'], 'readwrite');
      const card = await tx.objectStore('library_cards').get(id);
      if (!card) throw notFound('Library card', id);
      for (const readerId of readerIds) {
        if (!(await tx.objectStore('readers').getKey(readerId))) throw notFound('Reader', readerId);
      }
      const created: LibraryCard[] = [];
      for (const readerId of new Set(readerIds)) {
        if (readerId === card.reader_id) continue;
        const theirs = await tx.objectStore('library_cards').index('by_reader').getAll(readerId);
        if (theirs.some((c) => c.format === card.format && c.value === card.value)) continue;
        const copy: LibraryCard = { ...card, id: newId(), reader_id: readerId, created_at: nowIso() };
        await tx.objectStore('library_cards').add(copy);
        created.push(copy);
      }
      await tx.done;
      if (created.length) changed('library_cards');
      return created;
    },

    // Borrowed library ------------------------------------------------------
    async createLoan(input) {
      checkCalendarDate(input.due_date, 'due_date');
      const loan: Loan = {
        id: newId(),
        household_id: input.household_id,
        reader_id: input.reader_id,
        isbn: input.isbn,
        library_id: input.library_id ?? null,
        library_name: input.library_name ?? null,
        sticker_barcode: input.sticker_barcode ?? null,
        borrowed_at: input.borrowed_at ? toIso(input.borrowed_at) : nowIso(),
        due_date: input.due_date ?? null,
        returned_at: null,
        renew_count: 0,
      };
      const d = await getDb();
      if (!(await d.getKey('readers', loan.reader_id))) throw notFound('Reader', loan.reader_id);
      if (loan.library_id && !(await d.getKey('libraries', loan.library_id))) {
        throw notFound('Library', loan.library_id);
      }
      await d.add('loans', loan);
      changed('loans');
      return loan;
    },

    async getLoan(id) {
      return (await (await getDb()).get('loans', id)) ?? null;
    },

    async listLoans(householdId, options = {}) {
      const loans = await (await getDb()).getAllFromIndex('loans', 'by_household_borrowed', prefixRange(householdId));
      return loans
        .filter((loan) => {
          if (options.reader_id !== undefined && loan.reader_id !== options.reader_id) return false;
          if (options.active === true && loan.returned_at !== null) return false;
          if (options.active === false && loan.returned_at === null) return false;
          return true;
        })
        .reverse();
    },

    async listActiveLoans(readerId) {
      const loans = await (await getDb()).getAllFromIndex('loans', 'by_reader', readerId);
      return loans
        .filter((loan) => loan.returned_at === null)
        .sort(
          (a, b) =>
            (a.due_date ?? MAX_STRING).localeCompare(b.due_date ?? MAX_STRING) ||
            a.borrowed_at.localeCompare(b.borrowed_at) ||
            a.id.localeCompare(b.id),
        );
    },

    async listReturnedLoans(readerId) {
      const loans = await (await getDb()).getAllFromIndex('loans', 'by_reader', readerId);
      return loans
        .filter((loan) => loan.returned_at !== null)
        .sort((a, b) => b.returned_at!.localeCompare(a.returned_at!) || b.id.localeCompare(a.id));
    },

    async findActiveLoansBySticker(householdId, sticker) {
      const value = sticker.trim();
      if (!value) return [];
      const loans = await (await getDb()).getAllFromIndex('loans', 'by_sticker', value);
      return loans.filter((loan) => loan.household_id === householdId && loan.returned_at === null);
    },

    async updateLoan(id, patch) {
      checkCalendarDate(patch.due_date, 'due_date');
      if (patch.renew_count !== undefined && (!Number.isInteger(patch.renew_count) || patch.renew_count < 0)) {
        throw new DataStoreError('invalid', 'renew_count must be a whole number >= 0.');
      }
      if (patch.isbn !== undefined && (typeof patch.isbn !== 'string' || !patch.isbn)) {
        throw new DataStoreError('invalid', 'isbn must be a book key.');
      }
      // Normalised before the transaction, so a bad value never leaves it half done.
      const borrowedAt = patch.borrowed_at === undefined ? undefined : checkedTimestamp(patch.borrowed_at, 'borrowed_at');
      const returnedAt =
        patch.returned_at === undefined ? undefined : patch.returned_at === null ? null : checkedTimestamp(patch.returned_at, 'returned_at');
      const sticker = patch.sticker_barcode === undefined ? undefined : checkedSticker(patch.sticker_barcode);
      const tx = (await getDb()).transaction(['loans', 'readers', 'libraries', 'books'], 'readwrite');
      const existing = await tx.objectStore('loans').get(id);
      if (!existing) throw notFound('Loan', id);
      if (patch.reader_id !== undefined && !(await tx.objectStore('readers').getKey(patch.reader_id))) {
        throw notFound('Reader', patch.reader_id);
      }
      if (patch.library_id && !(await tx.objectStore('libraries').getKey(patch.library_id))) {
        throw notFound('Library', patch.library_id);
      }
      // A different book: it must be saved first (scanned, picked or added), like when borrowing.
      if (patch.isbn !== undefined && patch.isbn !== existing.isbn && !(await tx.objectStore('books').getKey(patch.isbn))) {
        throw notFound('Book', patch.isbn);
      }
      const next: Loan = {
        ...existing,
        ...patch,
        id,
        borrowed_at: borrowedAt ?? existing.borrowed_at,
        returned_at: returnedAt === undefined ? existing.returned_at : returnedAt,
        sticker_barcode: sticker === undefined ? existing.sticker_barcode : sticker,
      };
      await tx.objectStore('loans').put(next);
      await tx.done;
      changed('loans');
      return next;
    },

    async renewLoan(id) {
      const tx = (await getDb()).transaction(['loans', 'libraries', 'households'], 'readwrite');
      const existing = await tx.objectStore('loans').get(id);
      if (!existing) throw notFound('Loan', id);
      if (existing.returned_at !== null) {
        tx.abort();
        await tx.done.catch(() => undefined);
        throw new DataStoreError('invalid', 'A returned loan cannot be renewed.');
      }
      const library = existing.library_id ? await tx.objectStore('libraries').get(existing.library_id) : undefined;
      const days = library?.default_loan_days ?? DEFAULT_LOAN_DAYS;
      // "Today" in the household's time zone (the device's if it has none).
      const household = await tx.objectStore('households').get(existing.household_id);
      const zone = isTimeZone(household?.time_zone) ? household.time_zone : deviceTimeZone();
      const next: Loan = {
        ...existing,
        due_date: addDays(existing.due_date ?? calendarDateIn(new Date(now()), zone), days),
        renew_count: existing.renew_count + 1,
      };
      await tx.objectStore('loans').put(next);
      await tx.done;
      changed('loans');
      return next;
    },

    async unrenewLoan(id, previousDueDate) {
      checkCalendarDate(previousDueDate, 'due_date');
      const tx = (await getDb()).transaction('loans', 'readwrite');
      const existing = await tx.store.get(id);
      if (!existing) throw notFound('Loan', id);
      const next: Loan = { ...existing, due_date: previousDueDate, renew_count: Math.max(0, existing.renew_count - 1) };
      await tx.store.put(next);
      await tx.done;
      changed('loans');
      return next;
    },

    async returnLoan(id, returnedAt) {
      return store.updateLoan(id, { returned_at: returnedAt ?? nowIso() });
    },

    async unreturnLoan(id) {
      return store.updateLoan(id, { returned_at: null });
    },

    async deleteLoan(id) {
      await (await getDb()).delete('loans', id);
      changed('loans');
    },

    // Reads -----------------------------------------------------------------
    async markRead(readerId, isbn, readAt, options: MarkReadOptions = {}) {
      const how = checkReadHow(options.how);
      const status = options.status ?? 'confirmed';
      if (status !== 'pending' && status !== 'confirmed') throw new DataStoreError('invalid', 'A read is "pending" or "confirmed".');
      const tx = (await getDb()).transaction(['readers', 'read_events', 'read_summaries'], 'readwrite');
      const reader = await tx.objectStore('readers').get(readerId);
      if (!reader) throw notFound('Reader', readerId);
      const confirmedBy = status === 'confirmed' && options.confirmedBy ? await checkConfirmedBy(tx, options.confirmedBy) : null;

      const events = tx.objectStore('read_events');
      const summaries = tx.objectStore('read_summaries');
      if (readAt === undefined) {
        // Double-tap guard: ignore a repeat within READ_TAP_GUARD_MS of the latest read.
        const latest = latestEvent(await events.index('by_reader_isbn_read_at').getAll(bookRange(readerId, isbn)));
        if (isRepeatTap(latest?.read_at, now())) {
          await tx.done;
          return null;
        }
      }
      const readTime = readAt ? toIso(readAt) : nowIso();
      const event: ReadEvent = {
        id: newId(),
        household_id: reader.household_id,
        reader_id: readerId,
        isbn,
        read_at: readTime,
        how,
        status,
        confirmed_at: status === 'confirmed' ? (confirmedBy ? nowIso() : readTime) : null,
        confirmed_by: confirmedBy,
      };
      await events.add(event);
      // A pending read doesn't count until a grown-up confirms it.
      if (status === 'confirmed') await summaries.put(addToSummary((await summaries.get([readerId, isbn])) ?? null, event));
      await tx.done;
      changed('read_events');
      return event;
    },

    async confirmRead(eventId, confirmedBy) {
      const tx = (await getDb()).transaction(['readers', 'read_events', 'read_summaries'], 'readwrite');
      const existing = eventOut(await tx.objectStore('read_events').get(eventId));
      if (!existing) throw notFound('Read', eventId);
      if (existing.status === 'confirmed') {
        await tx.done;
        return existing;
      }
      const next: ReadEvent = { ...existing, status: 'confirmed', confirmed_at: nowIso(), confirmed_by: await checkConfirmedBy(tx, confirmedBy) };
      await tx.objectStore('read_events').put(next);
      await recomputeSummary(tx, next.reader_id, next.isbn);
      await tx.done;
      changed('read_events');
      return next;
    },

    async rejectRead(eventId) {
      const tx = (await getDb()).transaction(['read_events', 'read_summaries'], 'readwrite');
      const existing = eventOut(await tx.objectStore('read_events').get(eventId));
      if (!existing) throw notFound('Read', eventId);
      if (existing.status !== 'pending') throw new DataStoreError('blocked', 'Only a read waiting for a grown-up can be sent back.');
      await tx.objectStore('read_events').delete(eventId);
      await tx.done;
      changed('read_events');
      return existing;
    },

    async listPendingReads(householdId, readerId) {
      const rows = await (await getDb()).getAllFromIndex('read_events', 'by_household_status', [householdId, 'pending']);
      return rows
        .map((row) => eventOut(row))
        .filter((event) => readerId === undefined || event.reader_id === readerId)
        .sort((a, b) => b.read_at.localeCompare(a.read_at) || b.id.localeCompare(a.id));
    },

    async undoLatestRead(readerId, isbn) {
      const tx = (await getDb()).transaction(['read_events', 'read_summaries'], 'readwrite');
      const latest = latestEvent(
        await tx.objectStore('read_events').index('by_reader_isbn_read_at').getAll(bookRange(readerId, isbn)),
      );
      if (!latest) {
        await tx.done;
        return null;
      }
      await tx.objectStore('read_events').delete(latest.id);
      await recomputeSummary(tx, readerId, isbn);
      await tx.done;
      changed('read_events');
      return eventOut(latest);
    },

    async clearReads(readerId, isbn) {
      const tx = (await getDb()).transaction(['read_events', 'read_summaries'], 'readwrite');
      const keys = await tx.objectStore('read_events').index('by_reader_isbn_read_at').getAllKeys(bookRange(readerId, isbn));
      for (const key of keys) await tx.objectStore('read_events').delete(key);
      await tx.objectStore('read_summaries').delete([readerId, isbn]);
      await tx.done;
      if (keys.length > 0) changed('read_events');
      return keys.length;
    },

    async restoreReadEvent(event) {
      if (!event?.id || !event.reader_id || !event.isbn || !event.read_at) {
        throw new DataStoreError('invalid', 'Not a read event.');
      }
      const tx = (await getDb()).transaction(['readers', 'read_events', 'read_summaries'], 'readwrite');
      const reader = await tx.objectStore('readers').get(event.reader_id);
      if (!reader) throw notFound('Reader', event.reader_id);
      const restored: ReadEvent = {
        id: event.id,
        household_id: reader.household_id,
        reader_id: event.reader_id,
        isbn: event.isbn,
        read_at: toIso(event.read_at),
        how: event.how === 'self' || event.how === 'help' ? event.how : null,
        status: event.status === 'pending' ? 'pending' : 'confirmed',
        confirmed_at: event.status === 'pending' ? null : (event.confirmed_at ?? null),
        confirmed_by: event.status === 'pending' ? null : (event.confirmed_by ?? null),
      };
      await tx.objectStore('read_events').put(restored);
      await recomputeSummary(tx, restored.reader_id, restored.isbn);
      await tx.done;
      changed('read_events');
      return restored;
    },

    async getReadSummary(readerId, isbn) {
      return (await (await getDb()).get('read_summaries', [readerId, isbn])) ?? null;
    },

    async listReadSummaries(readerId) {
      const summaries = await (await getDb()).getAllFromIndex('read_summaries', 'by_reader_last', prefixRange(readerId));
      return summaries.reverse();
    },

    async listReadEvents(readerId, isbn) {
      const d = await getDb();
      const events =
        isbn === undefined
          ? await d.getAllFromIndex('read_events', 'by_reader_read_at', prefixRange(readerId))
          : await d.getAllFromIndex('read_events', 'by_reader_isbn_read_at', bookRange(readerId, isbn));
      return events.reverse().map((event) => eventOut(event));
    },

    async listReadEventsSince(readerId, since) {
      // The index orders by [reader_id, read_at], then the event id: oldest first, ties by id.
      const events = await (await getDb()).getAllFromIndex('read_events', 'by_reader_read_at', prefixRange(readerId, toIso(since)));
      return events.map((event) => eventOut(event));
    },

    async countReadsSince(readerId, since) {
      return (await getDb()).countFromIndex('read_summaries', 'by_reader_first', prefixRange(readerId, toIso(since)));
    },

    async countHouseholdReads(householdId) {
      // Every event minus the pending ones: older events have no status (confirmed), so they are in
      // by_household but never in by_household_status.
      const tx = (await getDb()).transaction('read_events');
      const events = tx.objectStore('read_events');
      const [all, pending] = await Promise.all([
        events.index('by_household').count(householdId),
        events.index('by_household_status').count([householdId, 'pending']),
      ]);
      await tx.done;
      return all - pending;
    },

    async listHouseholdReadEvents(householdId) {
      const rows = await (await getDb()).getAllFromIndex('read_events', 'by_household', householdId);
      return rows.filter((row) => isConfirmedRead(row)).map((row) => eventOut(row));
    },

    async listHouseholdReadSummaries(householdId) {
      return (await getDb()).getAllFromIndex('read_summaries', 'by_household', householdId);
    },

    // Reading journeys ------------------------------------------------------
    async startJourney(readerId, journeyId, startedAt) {
      const tx = (await getDb()).transaction(['readers', 'reader_journeys'], 'readwrite');
      const { journey } = await startIn(tx as unknown as StartTx, readerId, journeyId, startedAt);
      await tx.done;
      changed('reader_journeys', 'readers');
      return journey;
    },

    async startStandardJourney(readerId, theme, steps, startedAt) {
      const id = standardJourneyId(checkedTheme(theme), checkedCustomSteps(steps));
      const tx = (await getDb()).transaction(['custom_journeys', 'readers', 'reader_journeys'], 'readwrite');
      const { journey, reader } = await startIn(tx as unknown as StartTx, readerId, customJourneyRef(id), startedAt);
      const isNew = !(await tx.objectStore('custom_journeys').get(id));
      if (isNew) {
        await tx.objectStore('custom_journeys').add({
          id,
          household_id: reader.household_id,
          theme,
          steps,
          name: null,
          created_at: STANDARD_JOURNEY_AT,
          archived_at: STANDARD_JOURNEY_AT,
        });
      }
      await tx.done;
      if (isNew) changed('custom_journeys', 'reader_journeys', 'readers');
      else changed('reader_journeys', 'readers');
      return journey;
    },

    async getActiveJourney(readerId) {
      const d = await getDb();
      const reader = await d.get('readers', readerId);
      if (!reader?.active_journey_id) return null;
      const journey = await d.get('reader_journeys', reader.active_journey_id);
      return isActiveJourney(journey) ? normaliseJourney(journey) : null;
    },

    async listJourneyHistory(readerId) {
      const mine = await (await getDb()).getAllFromIndex('reader_journeys', 'by_reader_started', prefixRange(readerId));
      return mine.reverse().map(normaliseJourney);
    },

    async countCompletedJourneys(readerId) {
      const mine = await (await getDb()).getAllFromIndex('reader_journeys', 'by_reader_started', prefixRange(readerId));
      const counts: Record<string, number> = {};
      for (const journey of mine) {
        if (journey.completed_at !== null) counts[journey.journey_id] = (counts[journey.journey_id] ?? 0) + 1;
      }
      // Keys in journey id order, so the result is the same whatever order the records come in.
      return Object.fromEntries(Object.entries(counts).sort(([x], [y]) => x.localeCompare(y)));
    },

    async completeJourney(id, completedAt) {
      const tx = (await getDb()).transaction(['readers', 'reader_journeys'], 'readwrite');
      const existing = await tx.objectStore('reader_journeys').get(id);
      if (!existing) throw notFound('Reader journey', id);
      const next: ReaderJourney = {
        ...normaliseJourney(existing),
        completed_at: existing.completed_at ?? (completedAt ? toIso(completedAt) : nowIso()),
      };
      await tx.objectStore('reader_journeys').put(next);
      const reader = await tx.objectStore('readers').get(existing.reader_id);
      if (reader?.active_journey_id === id) await tx.objectStore('readers').put({ ...reader, active_journey_id: null });
      await tx.done;
      changed('reader_journeys', 'readers');
      return next;
    },

    async deleteReaderJourney(id) {
      const tx = (await getDb()).transaction(['readers', 'reader_journeys'], 'readwrite');
      const existing = await tx.objectStore('reader_journeys').get(id);
      await tx.objectStore('reader_journeys').delete(id);
      const reader = existing ? await tx.objectStore('readers').get(existing.reader_id) : undefined;
      if (reader?.active_journey_id === id) await tx.objectStore('readers').put({ ...reader, active_journey_id: null });
      await tx.done;
      changed('reader_journeys', 'readers');
    },

    // Backup and reset ------------------------------------------------------
    async exportBackup() {
      // Let the legacy cover step finish, so photos are (mostly) in cover_images.
      await coverStep;
      const tx = (await getDb()).transaction([...BACKUP_TABLES, 'cover_images', 'covers']);
      const tables = {} as BackupTables;
      for (const table of BACKUP_TABLES) {
        (tables as unknown as Record<string, unknown[]>)[table] = await tx.objectStore(table).getAll();
      }
      // The photos books and collections use, by reference. Read inside the transaction, encode after it.
      const blobs = new Map<string, Blob>();
      for (const book of [...tables.books, ...tables.collections]) {
        const ref = book.cover_url;
        if (!isLocalCoverRef(ref) || blobs.has(ref)) continue;
        const blob = await coverBlob(tx as unknown as CoverTx, ref);
        if (blob) blobs.set(ref, blob);
      }
      await tx.done;

      // Legacy "local-cover:<isbn>" photos are exported under their hash, like the rest.
      const covers: Record<string, string> = {};
      const renamed = new Map<string, string>();
      for (const [ref, blob] of blobs) {
        const key = ref.startsWith(COVER_PREFIX) ? ref : `${COVER_PREFIX}${await sha256Hex(blob)}`;
        if (key !== ref) renamed.set(ref, key);
        covers[key] = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
      }
      const exportedCover = <T extends { cover_url: string | null }>(row: T): T => {
        if (!isLocalCoverRef(row.cover_url)) return row;
        const ref = renamed.get(row.cover_url) ?? row.cover_url;
        return { ...row, cover_url: ref in covers ? ref : null };
      };
      tables.books = tables.books.map((book) => exportedCover(withMembership(book)));
      tables.collections = tables.collections.map(exportedCover);
      tables.reader_journeys = tables.reader_journeys.map(normaliseJourney);

      const backup: Backup = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        schema: DB_VERSION,
        exported_at: nowIso(),
        tables,
        covers,
      };
      return backup;
    },

    async importBackup(data) {
      const check = validateBackup(data, { maxSchema: DB_VERSION });
      if (!check.ok) {
        throw new DataStoreError('invalid', `Not a usable backup (${check.problem}${check.detail ? `: ${check.detail}` : ''}).`);
      }
      const { backup } = check;
      // Decode and verify every photo before touching the database.
      const images: CoverImageRecord[] = [];
      for (const [ref, text] of Object.entries(backup.covers)) {
        const bytes = base64ToBytes(text);
        const blob = new Blob([bytes as BlobPart], { type: sniffImageType(bytes) });
        const hash = ref.slice(COVER_PREFIX.length);
        if ((await sha256Hex(blob)) !== hash) throw new DataStoreError('invalid', `Cover photo ${ref} is damaged.`);
        images.push({ hash, blob, saved_at: backup.exported_at });
      }
      // Summaries are rebuilt from the events.
      const byBook = new Map<string, BackupReadEvent[]>();
      for (const event of backup.tables.read_events) {
        const key = `${event.reader_id}\u0000${event.isbn}`;
        byBook.set(key, [...(byBook.get(key) ?? []), event]);
      }

      const d = await getDb();
      const all = [...d.objectStoreNames];
      const tx = d.transaction(all, 'readwrite');
      for (const name of all) await tx.objectStore(name).clear();
      for (const table of BACKUP_TABLES) {
        const target = tx.objectStore(table) as unknown as { put(value: unknown): Promise<unknown> };
        for (const row of backup.tables[table] as unknown[]) await target.put(row);
      }
      for (const image of images) await tx.objectStore('cover_images').put(image);
      for (const events of byBook.values()) {
        const summary = summarize(events);
        if (summary) await tx.objectStore('read_summaries').put(summary);
      }
      await tx.objectStore('meta').put({ key: CURRENT_HOUSEHOLD_KEY, value: HOUSEHOLD_ID });
      await tx.objectStore('meta').put({ key: COVERS_REKEYED_KEY, value: true });
      await tx.done;
      revokeAllCoverUrls();
      changed(...ALL_TABLES);
      return summariseBackup(backup);
    },

    async resetDevice() {
      const d = await getDb();
      const all = [...d.objectStoreNames];
      const tx = d.transaction(all, 'readwrite');
      for (const name of all) await tx.objectStore(name).clear();
      await tx.done;
      revokeAllCoverUrls();
      changed(...ALL_TABLES);
    },
  };

  if (!hooks) return store as LocalDataStore & Extra;
  const extra = hooks.extend(store, {
    rawDb: () => conn,
    emit,
    broadcast: (tables) => channel?.postMessage({ tables }),
    now,
    revokeAllCoverUrls,
    onMissingCover: (listener) => {
      missingCover = listener;
    },
  });
  return Object.assign(store, extra);
}

export const ALL_TABLES: DataTable[] = [
  'households',
  'readers',
  'books',
  'covers',
  'home_items',
  'libraries',
  'loans',
  'library_cards',
  'collections',
  'parent_notes',
  'note_views',
  'custom_journeys',
  'read_events',
  'reader_journeys',
];
