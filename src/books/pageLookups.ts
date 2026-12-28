import { HOUSEHOLD_ID, getDataStore, withSyncLock, type DataStore } from '../data';
import { fetchPages, isFoundCount } from './details';
import { readCachedDetails } from './detailsCache';
import type { ProviderName } from './lookup';
import { hasIsbn } from './useBookDetails';

/**
 * Page counts for the household's books, found in the background (Book.pages_found): books just
 * added first, then the rest, one at a time with LOOKUP_PAUSE_MS between them, only while the app is
 * on screen and online, and in one tab. Nothing waits for it, and no screen starts it.
 *
 * Every book is asked of Open Library before any is asked of Google Books, which is asked only about
 * the books Open Library has no count for. So a Google that refuses (it often does without an API
 * key) can't hold up the books Open Library knows. After any failure (a 429, a timeout, a server
 * error) nothing more is asked of either for REST_MS. A book neither has a count for is remembered
 * on this device for FORGET_MS. Books without an ISBN are never looked up.
 */

export const LOOKUP_PAUSE_MS = 5000;
/** After a failure: this long before anything is asked again. */
export const REST_MS = 24 * 60 * 60 * 1000;
/** How long "no count here" is remembered. */
export const FORGET_MS = 30 * 24 * 60 * 60 * 1000;
/** Found counts are saved this many at a time, so screens showing books reload once, not once a book. */
export const SAVE_EVERY = 10;
/** After the app opens, and after the household's books change (ms). */
const START_AFTER_MS = 10_000;
const CHANGED_AFTER_MS = 2000;
const LOOK_AGAIN_MS = 60 * 60 * 1000;

export const PAGE_LOOKUPS_KEY = 'library-card:page-lookups';

type LookupStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** What this device remembers of its lookups. */
export interface PageLookupMemory {
  /** When a source last failed (ms), or null. */
  failedAt: number | null;
  /** When each source said it has no count for a book (ms), by ISBN. */
  none: Record<ProviderName, Record<string, number>>;
}

const within = (at: unknown, ms: number, now: number): at is number => typeof at === 'number' && now - at >= 0 && now - at < ms;

/** This device's memory, with what is too old (or from a clock since put back) left out. */
export function readMemory(storage: LookupStorage | null, now: number): PageLookupMemory {
  let v: { failedAt?: unknown; none?: Partial<Record<ProviderName, unknown>> } | null = null;
  try {
    v = JSON.parse(storage?.getItem(PAGE_LOOKUPS_KEY) ?? 'null');
  } catch {
    // Unreadable: start again.
  }
  const fresh = (list: unknown) => Object.fromEntries(Object.entries(list ?? {}).filter(([, at]) => within(at, FORGET_MS, now))) as Record<string, number>;
  return {
    failedAt: within(v?.failedAt, REST_MS, now) ? v.failedAt : null,
    none: { openlibrary: fresh(v?.none?.openlibrary), google: fresh(v?.none?.google) },
  };
}

function writeMemory(storage: LookupStorage | null, memory: PageLookupMemory): void {
  try {
    storage?.setItem(PAGE_LOOKUPS_KEY, JSON.stringify(memory));
  } catch {
    // No room: asked again next time.
  }
}

/** The next book and source to ask: Open Library for every book first, then Google Books. Null: nothing left. */
export function nextLookup(isbns: readonly string[], none: PageLookupMemory['none']): { isbn: string; source: ProviderName } | null {
  const first = isbns.find((isbn) => !(isbn in none.openlibrary));
  if (first) return { isbn: first, source: 'openlibrary' };
  const second = isbns.find((isbn) => !(isbn in none.google));
  return second ? { isbn: second, source: 'google' } : null;
}

export interface PageLookupDeps {
  store: Pick<DataStore, 'listBooksWithoutPages' | 'savePagesFound'>;
  /** Aborted when the app is hidden, goes offline or closes. */
  signal: AbortSignal;
  /** True once if the household's books changed since it was last asked. */
  changed?: () => boolean;
  fetch?: (source: ProviderName, isbn: string, signal: AbortSignal) => Promise<number | null>;
  /** A count this device already has (from "About this book"). */
  known?: (isbn: string) => number | null;
  storage?: LookupStorage | null;
  now?: () => number;
  pause?: (ms: number, signal: AbortSignal) => Promise<void>;
}

function defaultStorage(): LookupStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

/** Looks books up until none is left, a source fails, or `signal` aborts. */
export async function runPageLookups({
  store,
  signal,
  changed = () => false,
  fetch = fetchPages,
  known = (isbn) => readCachedDetails(isbn)?.details?.pageCount ?? null,
  storage = defaultStorage(),
  now = Date.now,
  pause = wait,
}: PageLookupDeps): Promise<void> {
  if (signal.aborted || readMemory(storage, now()).failedAt !== null) return;
  const list = async () => (await store.listBooksWithoutPages(HOUSEHOLD_ID)).map((b) => b.isbn).filter(hasIsbn);
  let found: { isbn: string; pages: number }[] = [];
  const save = async () => {
    const entries = found;
    found = [];
    if (entries.length) await store.savePagesFound(entries);
  };

  try {
    let isbns = await list();
    for (const isbn of isbns) {
      const pages = known(isbn);
      if (isFoundCount(pages)) found.push({ isbn, pages });
    }
    const had = new Set(found.map((f) => f.isbn));
    await save();
    let asked = false;
    while (!signal.aborted) {
      if (changed()) isbns = await list();
      found.forEach((f) => had.add(f.isbn));
      const memory = readMemory(storage, now());
      const next = nextLookup(isbns.filter((isbn) => !had.has(isbn)), memory.none);
      if (!next) return;
      if (asked) {
        await pause(LOOKUP_PAUSE_MS, signal);
        asked = false;
        continue; // a book added meanwhile goes first
      }
      asked = true;
      let pages: number | null;
      try {
        pages = await fetch(next.source, next.isbn, signal);
      } catch (error) {
        // Leaving the app or going offline isn't the source's doing.
        if (signal.aborted) return;
        console.warn('[pages] lookup failed; resting', next.source, error instanceof Error ? error.message : error);
        writeMemory(storage, { ...memory, failedAt: now() });
        return;
      }
      if (isFoundCount(pages)) {
        found.push({ isbn: next.isbn, pages });
        if (found.length >= SAVE_EVERY) await save();
      } else {
        memory.none[next.source][next.isbn] = now();
        writeMemory(storage, memory);
      }
    }
  } finally {
    await save();
  }
}

/** Runs the lookups for as long as the app is open (main.tsx, once). */
export async function startPageLookups(): Promise<void> {
  const store = await getDataStore();
  let controller: AbortController | null = null;
  let timer: number | undefined;
  let dirty = false;
  const able = () => document.visibilityState === 'visible' && navigator.onLine !== false;

  const run = async () => {
    if (controller || !able()) return;
    controller = new AbortController();
    const { signal } = controller;
    const changed = () => {
      const was = dirty;
      dirty = false;
      return was;
    };
    try {
      await withSyncLock(() => runPageLookups({ store, signal, changed }), { name: 'library-card-page-lookups' });
    } catch (error) {
      console.warn('[pages] lookups stopped', error);
    } finally {
      controller = null;
    }
    // Books that came in as it was finishing.
    if (dirty) soon(CHANGED_AFTER_MS);
  };
  const soon = (ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void run(), ms);
  };
  const onAble = () => {
    if (able()) soon(CHANGED_AFTER_MS);
    else controller?.abort();
  };

  store.subscribe((change) => {
    if (!change.tables.some((t) => t === 'home_items' || t === 'loans' || t === 'read_events' || t === 'books')) return;
    dirty = true;
    if (!controller) soon(CHANGED_AFTER_MS);
  });
  document.addEventListener('visibilitychange', onAble);
  window.addEventListener('online', onAble);
  window.addEventListener('offline', onAble);
  window.setInterval(() => void run(), LOOK_AGAIN_MS);
  soon(START_AFTER_MS);
}
