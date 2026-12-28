/**
 * Storage contract for Library Card.
 *
 * Every backend (local IndexedDB, Supabase, Cloudflare D1, ...) implements
 * this interface. It deliberately uses only plain JSON-friendly types so that
 * no backend-specific types leak into feature code.
 *
 * Conventions:
 * - All ids are opaque strings (adapters use UUIDs).
 * - All timestamps are ISO 8601 strings in UTC, e.g. "2026-01-31T09:15:00.000Z",
 *   so they sort correctly as strings. Calendar dates without a time
 *   ("due_date") are "YYYY-MM-DD" in the household's local time.
 *   "Since" queries take an instant; build local-time boundaries such as
 *   "start of today" with src/lib/dates.ts.
 * - Books are keyed by a "book key": a normalised ISBN-13 (digits only), or
 *   "noisbn-<id>" for a book without one. Fields named `isbn` hold a book key.
 * - There is one household per device, with the id HOUSEHOLD_ID ("main"), so
 *   devices that later sync together share it without remapping.
 * - Optional fields are stored as `null` when absent.
 * - "get" methods resolve to `null` when nothing matches. Mutations on a
 *   missing record reject with a DataStoreError of code "not_found".
 * - Every successful write notifies subscribers (see subscribe()).
 */

import type { Backup, BackupSummary } from './backup';

export type Id = string;
/** ISO 8601 timestamp in UTC. */
export type Timestamp = string;
/** Calendar date, "YYYY-MM-DD". */
export type CalendarDate = string;
/** Normalised ISBN-13, digits only. */
export type Isbn = string;
/** ISBN-13, or "noisbn-<id>" for a book without an ISBN. */
export type BookKey = string;

/** The id of the one household on each device. */
export const HOUSEHOLD_ID = 'main';

export interface Household {
  id: Id;
  name: string;
  /**
   * The household PIN as hashPin() (src/data/pin.ts) stores it, or null if no PIN is set. Never
   * the PIN itself. Changed only by setHouseholdPin / clearHouseholdPin; synced like any field.
   */
  parent_pin_hash: string | null;
  /**
   * IANA time zone "today" is counted in (due chips, renewals…), e.g. "Asia/Taipei". Missing or
   * null: the device's zone. Set when sync starts or a device joins, or in Settings.
   */
  time_zone?: string | null;
}

/** A child signs in with their library card; a grown-up by tapping their picture on the splash. */
export const READER_KINDS = ['child', 'grown_up'] as const;
export type ReaderKind = (typeof READER_KINDS)[number];

export interface Reader {
  id: Id;
  household_id: Id;
  display_name: string;
  /** Stored rows (and synced records, and backups) from before this field read as "child". */
  kind: ReaderKind;
  /**
   * A child's reads count once a grown-up confirms them. Missing (older rows) reads as true for a
   * child; always false for a grown-up.
   */
  needs_check: boolean;
  /** Avatar key (an emoji). Not a photo. */
  avatar: string;
  /** Unguessable token (>= 128 random bits, base64url) encoded in the reader's QR card. Unique. */
  card_token: string;
  /**
   * The reader's current journey (a reader_journeys id), or null. One field,
   * so "at most one active journey" holds even when devices sync later.
   */
  active_journey_id: Id | null;
}

export type BookSource = 'openlibrary' | 'google' | 'manual';

export interface Book {
  isbn: Isbn;
  title: string;
  authors: string[];
  /**
   * Display URL for the cover, or null. May be session-scoped (e.g. a blob:
   * URL for a photo stored on the device): render it, but don't copy it into
   * other storage. Passing it back to putBook() unchanged is fine.
   */
  cover_url: string | null;
  source: BookSource;
  /**
   * The collection (box set or series) the book belongs to, or null. At most one. Changed only by
   * setBookCollection / clearBookCollection (and deleteCollection): putBook keeps it. Missing
   * (older rows, records and backups) reads as null.
   */
  collection_id?: Id | null;
  /** Its number in the collection (1–9999), or null. Several editions may share a number. */
  volume?: number | null;
  /**
   * Its page count from a lookup (1–9999), or null. Written only by savePagesFound, and only while
   * it's empty. Missing (older rows, records and backups) reads as null. putBook keeps it.
   */
  pages_found?: number | null;
  /** Its page count as a grown-up typed it (1–9999), or null. Written only by setBookPages; shown instead of pages_found (bookPages). putBook keeps it. */
  pages_set?: number | null;
}

/** The most pages a book can have. */
export const MAX_PAGES = 9999;

/** Whether `n` can be a book's page count: a whole number, 1–9999. */
export const isPageCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_PAGES;

/** The page count to show: the typed one, else the one found, else null. */
export const bookPages = (book: Pick<Book, 'pages_found' | 'pages_set'> | null | undefined): number | null => book?.pages_set ?? book?.pages_found ?? null;

/** A book of the household's with no page count at all, and when it last came in (added, borrowed or read). */
export interface BookWithoutPages {
  isbn: Isbn;
  at: Timestamp;
}

/**
 * A box set or series: its books still count one by one; the set itself is never a read. Progress
 * and the trophy are worked out per reader from the books' confirmed reads (src/collections),
 * never stored.
 */
export interface Collection {
  /** collectionIdForIsbn(isbn) when it was made with a box ISBN (so two devices make the same one), else random. */
  id: Id;
  household_id: Id;
  /** 1–200 characters. */
  title: string;
  /** A display URL, as Book.cover_url (a catalogue address, or a photo stored on the device). */
  cover_url: string | null;
  /** The box's own ISBN-13, or null. */
  isbn: Isbn | null;
  /** How many books the set has (1–500), or null for a series of unknown length. */
  expected_count: number | null;
}

export const MAX_COLLECTION_TITLE = 200;
export const MAX_EXPECTED_COUNT = 500;
export const MAX_VOLUME = 9999;

/** A collection made from a box ISBN gets this id, the same on every device. */
export function collectionIdForIsbn(isbn: Isbn): Id {
  return `box-${isbn}`;
}

export interface HomeItem {
  /** The book key, so a household holds each book once. */
  id: BookKey;
  household_id: Id;
  isbn: BookKey;
  added_at: Timestamp;
}

export interface Library {
  id: Id;
  household_id: Id;
  name: string;
  /** Catalogue search URL with an {isbn} placeholder, e.g. "https://example.org/search?q={isbn}". */
  search_url_template: string | null;
  homepage_url: string | null;
  /** Used to suggest a due date when a loan is created. */
  default_loan_days: number;
  /** Library stickers start with this, used to tell them from other barcodes. */
  sticker_prefix: string | null;
}

export interface Loan {
  id: Id;
  household_id: Id;
  reader_id: Id;
  isbn: Isbn;
  library_id: Id | null;
  /** Free-text library name, used when the loan isn't linked to a Library. */
  library_name: string | null;
  /** The library's own barcode sticker on the book, if scanned. */
  sticker_barcode: string | null;
  borrowed_at: Timestamp;
  due_date: CalendarDate | null;
  returned_at: Timestamp | null;
  renew_count: number;
}

/** Barcode types a library card can use (scanner format names). */
export const LIBRARY_CARD_FORMATS = ['code_128', 'code_39', 'codabar', 'itf', 'ean_13'] as const;
export type LibraryCardFormat = (typeof LIBRARY_CARD_FORMATS)[number];

/**
 * A reader's library card number at one library, redrawn on the back of their printed card.
 * Only the value and barcode type are kept (never a photo).
 */
export interface LibraryCard {
  id: Id;
  household_id: Id;
  reader_id: Id;
  library_id: Id | null;
  /**
   * The library's name when the card was saved (and when its library is deleted), shown if
   * library_id is unset or its library is gone.
   */
  library_name: string | null;
  /** What the barcode holds, exactly as the library's scanner reads it (at most 200 characters). */
  value: string;
  format: LibraryCardFormat;
  /** Optional name for the card, e.g. "Swimming pool" (at most 100 characters). */
  label: string | null;
  created_at: Timestamp;
}

/** How a child read the book: by themselves, or with help. */
export const READ_HOWS = ['self', 'help'] as const;
export type ReadHow = (typeof READ_HOWS)[number];
/** A pending read waits for a grown-up; only confirmed reads count. */
export const READ_STATUSES = ['pending', 'confirmed'] as const;
export type ReadStatus = (typeof READ_STATUSES)[number];
/** confirmed_by for a read confirmed with the household PIN. */
export const CONFIRMED_BY_PIN = 'pin';

/** One "I read this!" tap. A book can be read many times. */
export interface ReadEvent {
  id: Id;
  /** Denormalised from the reader so household totals are indexed. */
  household_id: Id;
  reader_id: Id;
  isbn: BookKey;
  /**
   * When the child read it. Journeys (every confirmed read since a journey started, re-reads
   * included) and "first read" count from this, not the confirmation; the Bookstack's pile orders
   * by when a read counted (confirmed_at, src/staircase/stackItems.ts).
   */
  read_at: Timestamp;
  how: ReadHow | null;
  /** Missing (older events, records and backups) reads as "confirmed". */
  status: ReadStatus;
  confirmed_at: Timestamp | null;
  /** A grown-up reader's id, "pin", or null (a read that needed no check). */
  confirmed_by: string | null;
}

export interface MarkReadOptions {
  how?: ReadHow | null;
  /** Default "confirmed". */
  status?: ReadStatus;
  /** For a confirmed read: who confirmed it (a grown-up reader's id or "pin"). */
  confirmedBy?: string | null;
}

/**
 * Derived from a reader's CONFIRMED events for one book and kept up to date with every event
 * change. A reader has read a book when a summary exists. Pending reads never count here (they
 * are read from read_events: listPendingReads).
 */
export interface ReadSummary {
  reader_id: Id;
  isbn: BookKey;
  household_id: Id;
  /** The earliest read. The Family Staircase counts first reads (journeys count every read since 1.50.0). */
  first_read_at: Timestamp;
  last_read_at: Timestamp;
  /** Number of read events, 1 or more. */
  count: number;
}

export interface ReaderJourney {
  id: Id;
  reader_id: Id;
  /**
   * Which journey: a built-in id from src/journeys/journeys.ts, or customJourneyRef(id) for a
   * household's custom journey ("custom:<id>"). src/journeys/resolve.ts turns either into a definition.
   */
  journey_id: string;
  started_at: Timestamp;
  /** Set once the journey is finished. Permanent: undoing reads never clears it. */
  completed_at: Timestamp | null;
  /** Set when the reader switched to another journey before finishing this one. */
  abandoned_at: Timestamp | null;
}

/**
 * The eight built-in journeys, as themes a custom journey can use (its scene, poster art, colours
 * and direction). The same ids as src/journeys/journeys.ts (a test keeps them in step); here so the
 * data layer can check them without the journey definitions.
 */
export const JOURNEY_THEMES = [
  'ocean_deep',
  'redwood_tree',
  'ocean_cliff',
  'skyscraper',
  'rapunzel_tower',
  'hot_air_balloon',
  'ladder_to_the_moon',
  'rocket_through_space',
] as const;
export type JourneyTheme = (typeof JOURNEY_THEMES)[number];
export const isJourneyTheme = (value: unknown): value is JourneyTheme => (JOURNEY_THEMES as readonly unknown[]).includes(value);

/**
 * A household's own journey (1.25.0): one of the built-in themes at a length of its own. Shared by
 * the household and synced. Never deleted: archiving hides it from new starts, while readers already
 * on it keep going and their history keeps its name and theme.
 */
export interface CustomJourney {
  id: Id;
  household_id: Id;
  /** The built-in journey it looks like. Fixed when it's made. */
  theme: JourneyTheme;
  /** Books to finish, 3–30. Can only be raised (a merge keeps the larger). */
  steps: number;
  /** 1–100 characters, or null for the default name ("<Theme> · N books"). */
  name: string | null;
  created_at: Timestamp;
  /** When it was archived, or null. Permanent. */
  archived_at: Timestamp | null;
}

export const MIN_CUSTOM_JOURNEY_STEPS = 3;
export const MAX_CUSTOM_JOURNEY_STEPS = 30;
export const MAX_CUSTOM_JOURNEY_NAME = 100;

/** What a reader's journey_id holds for a custom journey: "custom:<id>" (within its 64 characters). */
export const CUSTOM_JOURNEY_PREFIX = 'custom:';
export const customJourneyRef = (id: Id): string => `${CUSTOM_JOURNEY_PREFIX}${id}`;
/** The custom journey's id in a journey_id, or null if it isn't one. */
export const customJourneyIdOf = (journeyId: string): Id | null =>
  journeyId.startsWith(CUSTOM_JOURNEY_PREFIX) && journeyId.length > CUSTOM_JOURNEY_PREFIX.length ? journeyId.slice(CUSTOM_JOURNEY_PREFIX.length) : null;

/**
 * A built-in journey at another length (1.52.0): a hidden row in custom_journeys with a fixed id,
 * "std-<theme>-<steps>", archived from the start. Every field is the same whichever device makes it
 * (these fixed times too), so two devices making the same one end with one identical row. The screens
 * show it as the built-in; versions before 1.52.0 as an archived custom journey ("<Theme> · N books").
 */
export const STANDARD_JOURNEY_AT: Timestamp = '2026-01-01T00:00:00.000Z';
export const standardJourneyId = (theme: JourneyTheme, steps: number): Id => `std-${theme}-${steps}`;
/** The theme and length in a standard journey's id, or null for any other custom journey's id. */
export function parseStandardJourneyId(id: Id): { theme: JourneyTheme; steps: number } | null {
  const match = /^std-([a-z_]+)-([1-9]\d?)$/.exec(id);
  if (!match || !isJourneyTheme(match[1])) return null;
  const steps = Number(match[2]);
  return steps >= MIN_CUSTOM_JOURNEY_STEPS && steps <= MAX_CUSTOM_JOURNEY_STEPS ? { theme: match[1], steps } : null;
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

/** The PIN is not patched: setHouseholdPin / clearHouseholdPin change it. */
export type HouseholdPatch = Partial<Omit<Household, 'id' | 'parent_pin_hash'>>;

/** card_token is generated by the adapter when omitted. */
/** kind defaults to "child"; needs_check to true (for a child). */
export type NewReader = Pick<Reader, 'household_id' | 'display_name' | 'avatar'> &
  Partial<Pick<Reader, 'card_token' | 'kind' | 'needs_check'>>;
export type ReaderPatch = Partial<Pick<Reader, 'display_name' | 'avatar' | 'kind' | 'needs_check'>>;

export type NewLibrary = Pick<Library, 'household_id' | 'name'> &
  Partial<Pick<Library, 'search_url_template' | 'homepage_url' | 'default_loan_days' | 'sticker_prefix'>>;
export type LibraryPatch = Partial<Omit<Library, 'id' | 'household_id'>>;

export type NewLoan = Pick<Loan, 'household_id' | 'reader_id' | 'isbn'> &
  Partial<Pick<Loan, 'library_id' | 'library_name' | 'sticker_barcode' | 'borrowed_at' | 'due_date'>>;
export type LoanPatch = Partial<
  Pick<
    Loan,
    | 'isbn'
    | 'library_id'
    | 'library_name'
    | 'sticker_barcode'
    | 'borrowed_at'
    | 'due_date'
    | 'returned_at'
    | 'reader_id'
    | 'renew_count'
  >
>;

/** When a parent note shows: after the reader's next new book, or when they finish a journey. */
export const NOTE_TRIGGERS = ['after_book', 'journey_done'] as const;
export type NoteTrigger = (typeof NOTE_TRIGGERS)[number];
/** A note's target for every child. */
export const NOTE_EVERYONE = 'everyone';
export const MAX_NOTE_TEXT = 500;
export const MAX_NOTE_STICKER = 32;

/** A short note from a grown-up that a child sees at a moment (src/notes). */
export interface ParentNote {
  id: Id;
  household_id: Id;
  /** The grown-up reader who wrote it, or null when written in Grown-ups ("From your grown-ups"). */
  author_id: Id | null;
  /** A child's reader id, or NOTE_EVERYONE. */
  target: Id;
  trigger: NoteTrigger;
  /** 1–500 characters. */
  text: string;
  /** One emoji, or null. */
  sticker: string | null;
  /** Order among the notes (lowest first). */
  position: number;
  created_at: Timestamp;
}

/** A child saw a note ("Thank you!"). One per note and reader, never a counter; deleting it shows the note again. */
export interface NoteView {
  /** noteViewId(note_id, reader_id): the same on every device. */
  id: string;
  household_id: Id;
  note_id: Id;
  reader_id: Id;
  seen_at: Timestamp;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A UUID in 22 characters (its 16 bytes as base64url); any other id as it is. */
function compactId(id: Id): string {
  if (!UUID.test(id)) return id;
  const hex = id.replace(/-/g, '');
  let binary = '';
  for (let i = 0; i < 32; i += 2) binary += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * A note view's id, the same on every device: "<note>:<reader>", each UUID written in 22
 * characters so the synced record id ("note_views:<id>") stays within sync's 64-character limit.
 */
export const noteViewId = (noteId: Id, readerId: Id) => `${compactId(noteId)}:${compactId(readerId)}`;

export type NewParentNote = Pick<ParentNote, 'household_id' | 'target' | 'trigger' | 'text'> &
  Partial<Pick<ParentNote, 'author_id' | 'sticker' | 'position'>>;
export type ParentNotePatch = Partial<Pick<ParentNote, 'target' | 'trigger' | 'text' | 'sticker' | 'author_id'>>;

/** name missing, null or blank: the default name. */
export type NewCustomJourney = Pick<CustomJourney, 'household_id' | 'theme' | 'steps'> & Partial<Pick<CustomJourney, 'name'>>;
/** The theme can't change; steps can only go up. */
export type CustomJourneyPatch = Partial<Pick<CustomJourney, 'name' | 'steps'>>;

export type NewCollection = Pick<Collection, 'household_id' | 'title'> & Partial<Pick<Collection, 'cover_url' | 'isbn' | 'expected_count'>>;
export type CollectionPatch = Partial<Pick<Collection, 'title' | 'cover_url' | 'isbn' | 'expected_count'>>;
/** One book for setBooksCollection: its key and its number in the collection (missing or null: none). */
export interface BookCollectionEntry {
  isbn: BookKey;
  volume?: number | null;
}

export type NewLibraryCard = Pick<LibraryCard, 'household_id' | 'reader_id' | 'value' | 'format'> &
  Partial<Pick<LibraryCard, 'library_id' | 'label'>>;
export type LibraryCardPatch = Partial<Pick<LibraryCard, 'library_id' | 'value' | 'format' | 'label'>>;

export interface ListLoansOptions {
  /** true: only loans not yet returned. false: only returned. Omitted: all. */
  active?: boolean;
  reader_id?: Id;
}

/** What deleteReader() would remove, for the confirm. */
export interface DeleteReaderPreview {
  /** Read events ("I read this!" taps). */
  readEvents: number;
  /** Different books read. */
  booksRead: number;
  journeys: number;
  returnedLoans: number;
  /** Loans not yet returned. deleteReader() refuses while this is above 0. */
  activeLoans: number;
  /** Library card barcodes (deleted with the reader). */
  libraryCards: number;
  /** Parent notes written only for this reader (deleted with them; their seen notes go too). */
  notes: number;
}

/** Loan length when a library sets none, or a loan has no library. */
export const DEFAULT_LOAN_DAYS = 30;

/** A second "I read this!" on the same book by the same reader within this window is ignored. */
export const READ_TAP_GUARD_MS = 10_000;

/** Largest cover photo saveCoverImage accepts (older photos and backups may be this large). */
export const MAX_COVER_BYTES = 512 * 1024;

/**
 * New cover photos are re-encoded to at most this, so every one still fits the sync relay's
 * 512 KB limit once sealed and padded to its 16 KB size bucket (src/sync/photos.ts).
 */
export const COVER_TARGET_BYTES = 480 * 1024;

// ---------------------------------------------------------------------------
// Change notifications
// ---------------------------------------------------------------------------

export type DataTable =
  | 'households'
  | 'readers'
  | 'books'
  | 'covers'
  | 'home_items'
  | 'libraries'
  | 'loans'
  | 'library_cards'
  | 'collections'
  | 'parent_notes'
  | 'note_views'
  | 'custom_journeys'
  /** Read events; read summaries change with them. */
  | 'read_events'
  | 'reader_journeys';

export interface DataChange {
  /** Tables touched by the write. */
  tables: DataTable[];
  /** false for writes made in this tab, true for writes from another tab or device. */
  remote: boolean;
}

export type DataChangeListener = (change: DataChange) => void;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type DataStoreErrorCode =
  | 'not_found'
  /** A uniqueness rule would be broken, e.g. a duplicate card token. */
  | 'conflict'
  /** Not allowed while other data depends on it, e.g. deleting a reader with active loans. */
  | 'blocked'
  /** Not allowed while sync is on, e.g. restoring a backup (the sync adapter only). */
  | 'sync_enabled'
  | 'invalid'
  | 'unavailable';

export class DataStoreError extends Error {
  readonly code: DataStoreErrorCode;

  constructor(code: DataStoreErrorCode, message: string) {
    super(message);
    this.name = 'DataStoreError';
    this.code = code;
  }
}

export function isDataStoreError(error: unknown, code?: DataStoreErrorCode): error is DataStoreError {
  return error instanceof DataStoreError && (code === undefined || error.code === code);
}

// ---------------------------------------------------------------------------
// The contract
// ---------------------------------------------------------------------------

export interface DataStore {
  /** Short adapter name, e.g. "local". For diagnostics only. */
  readonly adapterName: string;

  /**
   * Calls listener after every successful write, including writes from other
   * tabs (and, for synced backends, other devices). Returns an unsubscribe function.
   */
  subscribe(listener: DataChangeListener): () => void;

  // Household ---------------------------------------------------------------
  /** This device's household (id HOUSEHOLD_ID), created on first use. */
  getCurrentHousehold(): Promise<Household>;
  getHousehold(id: Id): Promise<Household | null>;
  /** A name is trimmed and must not be empty ("invalid"). A parent_pin_hash in the patch is "invalid". */
  updateHousehold(id: Id, patch: HouseholdPatch): Promise<Household>;
  /** Set (or change) the household PIN: 4–6 digits, else "invalid". Stores only its hash. */
  setHouseholdPin(pin: string): Promise<void>;
  /** True if `pin` is the household PIN; false if it isn't, or no PIN is set. Takes ~0.3 s. */
  verifyHouseholdPin(pin: string): Promise<boolean>;
  /** Remove the household PIN. Refused with "blocked" while sync is on (a synced household keeps one). */
  clearHouseholdPin(): Promise<void>;

  // Readers -----------------------------------------------------------------
  createReader(input: NewReader): Promise<Reader>;
  getReader(id: Id): Promise<Reader | null>;
  getReaderByCardToken(token: string): Promise<Reader | null>;
  listReaders(householdId: Id): Promise<Reader[]>;
  updateReader(id: Id, patch: ReaderPatch): Promise<Reader>;
  /** Issues a new card token. The old card stops working immediately. */
  rotateCardToken(readerId: Id): Promise<Reader>;
  /**
   * Deletes the reader with their read events, read summaries, journeys, returned loans, library
   * cards, the notes written only for them and every record of them seeing a note (one delete per
   * row, one transaction). Rejects with "blocked" while the reader has loans not yet returned.
   */
  deleteReader(id: Id): Promise<void>;
  /** Counts what deleteReader() would remove, without deleting. "not_found" for an unknown reader. */
  previewDeleteReader(id: Id): Promise<DeleteReaderPreview>;

  // Books (shared metadata cache, not owned by a household) -----------------
  getBook(isbn: Isbn): Promise<Book | null>;
  /** Missing ISBNs are simply absent from the result. */
  getBooks(isbns: Isbn[]): Promise<Book[]>;
  /** Insert or replace. A saved book keeps its collection, its number in it and both page counts, whatever is passed. */
  putBook(book: Book): Promise<Book>;
  /**
   * Page counts from a lookup, in one transaction with one change notification. Only a book with no
   * pages_found gets one, so nothing found or typed is ever replaced; unknown books and numbers that
   * aren't a page count are skipped. Returns how many were saved.
   */
  savePagesFound(entries: readonly { isbn: BookKey; pages: number }[]): Promise<number>;
  /** The page count a grown-up typed; null goes back to the found one. "not_found" for an unknown book, "invalid" for a bad number. */
  setBookPages(isbn: BookKey, pages: number | null): Promise<Book>;
  /** The household's books (at Home, on loan or read) that have an ISBN and no page count, the latest first. */
  listBooksWithoutPages(householdId: Id): Promise<BookWithoutPages[]>;
  /**
   * Stores a cover photo (at most MAX_COVER_BYTES) and returns a cover_url to
   * save on a book with putBook(). Photos are kept by content (SHA-256), so the
   * same image is stored once. Does not change any book.
   */
  saveCoverImage(image: Blob): Promise<string>;
  /**
   * True when the book's cover is a photo whose bytes aren't on this device yet (synced from
   * another device, still on its way). Such a book shows no cover here, and its photo can't be
   * edited until it arrives. False for no cover, a catalogue cover or a photo that is here.
   */
  isCoverPhotoMissing(isbn: Isbn): Promise<boolean>;

  // Collections (box sets and series) ---------------------------------------
  /**
   * Title trimmed (1–200), isbn a 13-digit ISBN or null, expected_count 1–500 or null ("invalid"
   * otherwise). With an isbn the id is collectionIdForIsbn(isbn): "conflict" if that one exists.
   */
  createCollection(input: NewCollection): Promise<Collection>;
  getCollection(id: Id): Promise<Collection | null>;
  /** Sorted by title. */
  listCollections(householdId: Id): Promise<Collection[]>;
  /** Same checks as createCollection. The id never changes (not even with a new isbn). */
  updateCollection(id: Id, patch: CollectionPatch): Promise<Collection>;
  /** Keeps its books and unlinks them (collection_id and volume cleared), in one transaction. */
  deleteCollection(id: Id): Promise<void>;
  /**
   * Puts a saved book in a collection with a number (1–9999, or null), moving it out of any other.
   * "not_found" for an unknown book or collection, "invalid" for a bad number.
   */
  setBookCollection(isbn: BookKey, collectionId: Id, volume: number | null): Promise<Book>;
  /**
   * Puts several saved books in a collection at once (each moving out of any other), with their
   * numbers (1–9999; missing or null: none), and puts each one at Home if it isn't (a borrowed
   * book), so the set shows on the shelf. Everything is checked first ("not_found" for an unknown
   * collection, "invalid" for a bad number or a book listed twice), then every book is written in
   * one transaction with one change notification. Books that don't exist (any more) are skipped.
   * Returns how many books were put in the collection.
   */
  setBooksCollection(collectionId: Id, entries: readonly BookCollectionEntry[]): Promise<number>;
  /** Takes a book out of its collection (the book is kept). */
  clearBookCollection(isbn: BookKey): Promise<Book>;
  /** The collection's books, by number (unnumbered last), then key. */
  listCollectionBooks(collectionId: Id): Promise<Book[]>;

  // Parent notes --------------------------------------------------------------
  /** Every note in the household, by position (then oldest first). */
  listNotes(householdId: Id): Promise<ParentNote[]>;
  /**
   * Text trimmed (1–500), sticker one emoji (≤ 32 characters) or null, trigger one of
   * NOTE_TRIGGERS, target NOTE_EVERYONE or a child ("invalid" / "not_found"), author_id null or a
   * grown-up reader. position defaults to after the last note.
   */
  createNote(input: NewParentNote): Promise<ParentNote>;
  /** Same checks as createNote. */
  updateNote(id: Id, patch: ParentNotePatch): Promise<ParentNote>;
  /** Deletes the note and every record of it being seen. */
  deleteNote(id: Id): Promise<void>;
  /** Puts these notes first, in this order (positions 1, 2, …); the rest keep their order after them. */
  reorderNotes(householdId: Id, ids: Id[]): Promise<ParentNote[]>;
  /** The notes a reader can get (for them or everyone), by position, with when they saw each (null: not yet). */
  listNotesForReader(readerId: Id): Promise<{ note: ParentNote; seen_at: Timestamp | null }[]>;
  /** Every "seen" record in the household. */
  listNoteViews(householdId: Id): Promise<NoteView[]>;
  /** The reader saw the note. Seen already: the first time is kept. "not_found" for an unknown note or reader. */
  markNoteSeen(noteId: Id, readerId: Id, seenAt?: Timestamp): Promise<NoteView>;
  /** "Show again": forgets that the reader saw the note. */
  showAgain(noteId: Id, readerId: Id): Promise<void>;

  // Home library (one row per household + ISBN) ------------------------------
  /** Idempotent: adding an ISBN already in the household returns the existing item. */
  addHomeItem(householdId: Id, isbn: Isbn): Promise<HomeItem>;
  getHomeItem(householdId: Id, isbn: Isbn): Promise<HomeItem | null>;
  /** Newest first. */
  listHomeItems(householdId: Id): Promise<HomeItem[]>;
  /** Removes the book from Home only (the id is its book key). The book and every read of it are kept. */
  removeHomeItem(id: Id): Promise<void>;

  // Libraries (the places loans come from) ----------------------------------
  createLibrary(input: NewLibrary): Promise<Library>;
  getLibrary(id: Id): Promise<Library | null>;
  /** Sorted by name. */
  listLibraries(householdId: Id): Promise<Library[]>;
  updateLibrary(id: Id, patch: LibraryPatch): Promise<Library>;
  /**
   * Loans that pointed at the library are kept: library_id becomes null and
   * the library's name is copied to library_name (one write per loan).
   */
  deleteLibrary(id: Id): Promise<void>;

  // Borrowed library --------------------------------------------------------
  /** Rejects with "not_found" for an unknown reader or library. */
  createLoan(input: NewLoan): Promise<Loan>;
  getLoan(id: Id): Promise<Loan | null>;
  /** Newest borrowed first. */
  listLoans(householdId: Id, options?: ListLoansOptions): Promise<Loan[]>;
  /** The reader's loans not yet returned, soonest due first (no due date last). */
  listActiveLoans(readerId: Id): Promise<Loan[]>;
  /** The reader's returned loans, most recently returned first. */
  listReturnedLoans(readerId: Id): Promise<Loan[]>;
  /**
   * Active loans anywhere in the household with this library sticker, any
   * library. More than one means a duplicate: see pickStickerWinner().
   */
  findActiveLoansBySticker(householdId: Id, sticker: string): Promise<Loan[]>;
  /**
   * Edit a loan (grown-ups). reader_id, library_id and isbn must exist ("not_found"; isbn is a
   * saved book's key). borrowed_at and returned_at are timestamps (returned_at null makes the loan
   * active again), due_date YYYY-MM-DD or null, sticker_barcode trimmed text (empty clears it),
   * renew_count a whole number of 0 or more ("invalid" otherwise). Reads are never touched.
   */
  updateLoan(id: Id, patch: LoanPatch): Promise<Loan>;
  /**
   * Adds the library's default_loan_days (DEFAULT_LOAN_DAYS without a library)
   * to the due date (today when there is none) and counts the renewal.
   * Rejects with "invalid" for a returned loan.
   */
  renewLoan(id: Id): Promise<Loan>;
  /** Undoes renewLoan: puts the previous due date back and takes one off renew_count. */
  unrenewLoan(id: Id, previousDueDate: CalendarDate | null): Promise<Loan>;
  /** Shorthand for updateLoan(id, { returned_at }). Defaults to now. */
  returnLoan(id: Id, returnedAt?: Timestamp): Promise<Loan>;
  /** Undoes returnLoan: the loan is active again. */
  unreturnLoan(id: Id): Promise<Loan>;
  deleteLoan(id: Id): Promise<void>;

  // Library card barcodes (printed on the back of a reader's card) ----------
  /**
   * The value is trimmed and checked for its format (see checkLibraryCardBarcode: "invalid"
   * otherwise); a label is trimmed (empty clears it, at most 100 characters). "not_found" for an
   * unknown reader or library. The library's name is copied onto the card.
   */
  addLibraryCard(input: NewLibraryCard): Promise<LibraryCard>;
  getLibraryCard(id: Id): Promise<LibraryCard | null>;
  /** The reader's library cards, newest first. */
  listLibraryCards(readerId: Id): Promise<LibraryCard[]>;
  /** Every reader's library cards in the household, newest first. */
  listHouseholdLibraryCards(householdId: Id): Promise<LibraryCard[]>;
  /** Same checks as addLibraryCard. Changing the library copies the new library's name. */
  updateLibraryCard(id: Id, patch: LibraryCardPatch): Promise<LibraryCard>;
  deleteLibraryCard(id: Id): Promise<void>;
  /**
   * Gives each reader their own copy of the card (same library, value, format and label).
   * Readers that already have this value and format, and the card's own reader, are skipped.
   * "not_found" for an unknown card or reader. Returns the new cards.
   */
  copyLibraryCardToReaders(id: Id, readerIds: Id[]): Promise<LibraryCard[]>;

  // Reads ("I read this!") --------------------------------------------------
  /**
   * Adds one read event and returns it. Every call adds a new event (re-reads
   * count), except that without `readAt` a call within READ_TAP_GUARD_MS of
   * this reader's latest read of the book (pending or not) is ignored and returns null.
   * Options: how ("self" / "help"), status ("pending" waits for a grown-up; default "confirmed")
   * and confirmedBy ("pin" or a grown-up reader's id). "invalid" / "not_found" otherwise.
   */
  markRead(readerId: Id, isbn: BookKey, readAt?: Timestamp, options?: MarkReadOptions): Promise<ReadEvent | null>;
  /**
   * A grown-up confirms a pending read: it counts from its read_at. confirmedBy is "pin" or a
   * grown-up reader's id. An already confirmed read is returned unchanged. "not_found" for an
   * unknown read.
   */
  confirmRead(eventId: Id, confirmedBy: string): Promise<ReadEvent>;
  /** "Not yet": deletes a pending read. "blocked" for a confirmed one, "not_found" if it's gone. */
  rejectRead(eventId: Id): Promise<ReadEvent>;
  /** Pending reads in the household (or one reader's), newest read first. */
  listPendingReads(householdId: Id, readerId?: Id): Promise<ReadEvent[]>;
  /**
   * Removes the reader's latest event for the book (latest read_at, then id)
   * and returns it, or null if there is none.
   */
  undoLatestRead(readerId: Id, isbn: BookKey): Promise<ReadEvent | null>;
  /**
   * Deletes every read event of this reader for the book, and its summary, in
   * one transaction. Returns how many events were removed. Journeys already
   * completed stay completed.
   */
  clearReads(readerId: Id, isbn: BookKey): Promise<number>;
  /** Puts a removed event back with the same id (for Undo). */
  restoreReadEvent(event: ReadEvent): Promise<ReadEvent>;
  getReadSummary(readerId: Id, isbn: BookKey): Promise<ReadSummary | null>;
  /** One per book the reader has read; most recently read first. */
  listReadSummaries(readerId: Id): Promise<ReadSummary[]>;
  /** Newest first; all books, or one book when `isbn` is given. */
  listReadEvents(readerId: Id, isbn?: BookKey): Promise<ReadEvent[]>;
  /**
   * The reader's read events with read_at at or after `since` (inclusive), pending ones too, oldest
   * first (read_at, then id). Journey progress (1.50.0) counts the confirmed ones since the
   * journey's started_at (src/journeys/progress.ts): one indexed range, only that journey's reads.
   */
  listReadEventsSince(readerId: Id, since: Timestamp): Promise<ReadEvent[]>;
  /**
   * Distinct books whose FIRST read is at or after `since`; re-reads of books first read earlier
   * are not counted. Not journey progress since 1.50.0 (that counts every confirmed read since the
   * start: listReadEventsSince). Use src/lib/dates.ts for local-time boundaries.
   */
  countReadsSince(readerId: Id, since: Timestamp): Promise<number>;
  /**
   * Every CONFIRMED read in the household, re-reads included (pending reads don't count until a
   * grown-up confirms them): the number of books on the Bookstack and the hub's "books read
   * together". Journeys count the same kind of reads per reader since the journey started
   * (listReadEventsSince), by read time.
   */
  countHouseholdReads(householdId: Id): Promise<number>;
  /**
   * Every CONFIRMED read event in the household, re-reads included (events from before reads had a
   * status count as confirmed), in no particular order: the Bookstack's books (1.34.0).
   */
  listHouseholdReadEvents(householdId: Id): Promise<ReadEvent[]>;
  /** Every reader's summaries in the household (the Family Staircase), in no particular order. */
  listHouseholdReadSummaries(householdId: Id): Promise<ReadSummary[]>;

  // Custom journeys (1.25.0) -----------------------------------------------
  /**
   * theme one of JOURNEY_THEMES, steps a whole number 3–30, name trimmed 1–100 or none ("invalid"
   * otherwise). A new random id.
   */
  createCustomJourney(input: NewCustomJourney): Promise<CustomJourney>;
  getCustomJourney(id: Id): Promise<CustomJourney | null>;
  /** Oldest first. Archived ones only with includeArchived (the hidden standard ones, parseStandardJourneyId, among them). */
  listCustomJourneys(householdId: Id, options?: { includeArchived?: boolean }): Promise<CustomJourney[]>;
  /**
   * Renames (null or blank: the default name) and/or raises the length. "invalid" for a lower or
   * out-of-range length, a bad name, any attempt to change the theme, or a standard journey (its id
   * is its length); "not_found" for an unknown id.
   */
  updateCustomJourney(id: Id, patch: CustomJourneyPatch): Promise<CustomJourney>;
  /** Sets archived_at (an archived one keeps its first time). Never deletes. */
  archiveCustomJourney(id: Id, archivedAt?: Timestamp): Promise<CustomJourney>;

  // Reading journeys --------------------------------------------------------
  /**
   * Starts a journey and makes it the reader's active_journey_id. A journey
   * that was still active is stopped first (abandoned_at is set), all in one
   * transaction.
   */
  startJourney(readerId: Id, journeyId: string, startedAt?: Timestamp): Promise<ReaderJourney>;
  /**
   * startJourney for a built-in journey at another length (1.52.0): also saves its hidden row
   * (standardJourneyId) unless it's there already, in the same transaction. "invalid" for an unknown
   * theme or a length outside 3–30.
   */
  startStandardJourney(readerId: Id, theme: JourneyTheme, steps: number, startedAt?: Timestamp): Promise<ReaderJourney>;
  /**
   * The journey readers.active_journey_id points to, or null if it is unset,
   * missing, completed or abandoned.
   */
  getActiveJourney(readerId: Id): Promise<ReaderJourney | null>;
  /** Every journey the reader started, newest first: active, completed and abandoned. */
  listJourneyHistory(readerId: Id): Promise<ReaderJourney[]>;
  /** How many times the reader completed each journey: journey_id -> count. */
  countCompletedJourneys(readerId: Id): Promise<Record<string, number>>;
  /**
   * Sets completed_at (the first completion is kept) and clears the reader's
   * active_journey_id if it pointed here. Permanent.
   */
  completeJourney(id: Id, completedAt?: Timestamp): Promise<ReaderJourney>;
  /** Removes a journey (e.g. a reader switches before finishing) and clears the pointer to it. */
  deleteReaderJourney(id: Id): Promise<void>;

  // Backup and reset --------------------------------------------------------
  /**
   * Everything on this device as a backup (see src/data/backup.ts): every
   * table except read_summaries, and each cover photo a book uses.
   */
  exportBackup(): Promise<Backup>;
  /**
   * Checks `data` with validateBackup() ("invalid" if it fails, or a photo
   * doesn't match its hash), then replaces ALL local data with it in one
   * transaction and rebuilds read_summaries. Returns the restored counts.
   */
  importBackup(data: unknown): Promise<BackupSummary>;
  /** Deletes all local data, including the household. getCurrentHousehold() then starts afresh. */
  resetDevice(): Promise<void>;
}
