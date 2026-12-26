import { useSyncExternalStore } from 'react';

/**
 * What this device knows about finishes waiting to be seen (1.55.0; docs/journeys.md, "The finish"), by
 * reader_journeys id. Never synced or backed up; cleared by "Reset this device". Apart from the
 * celebrated list (celebration.ts), which only the medal card's button writes:
 *
 * - **played**: its medal has shown here, so if it comes up again it can be skipped;
 * - **later**: put off with "Later" (or Back): it isn't asked about again until the next sign-in, not
 *   even after a reload. The hub's journey tile opens it meanwhile.
 *
 * And in memory, for this page only: the finish that's **playing**, and the journey **on screen**
 * (#/journey), which starts its finish at once, with no question, when it's done.
 */

const PLAYED_KEY = 'library-card:finish-played';
const LATER_KEY = 'library-card:finish-later';

const memory = new Map<string, string[]>();
let playing: string | null = null;
let onScreen: string | null = null;
let version = 0;
const listeners = new Set<() => void>();
const notify = () => {
  version++;
  listeners.forEach((fn) => fn());
};

function readList(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return memory.get(key) ?? [];
  }
}

function writeList(key: string, ids: Iterable<string>): void {
  const list = [...new Set(ids)];
  memory.set(key, list);
  try {
    if (list.length) window.localStorage.setItem(key, JSON.stringify(list));
    else window.localStorage.removeItem(key);
  } catch {
    // Kept in memory for this page.
  }
  notify();
}

const without = (key: string, id: string) => {
  const list = readList(key);
  if (list.includes(id)) writeList(key, list.filter((x) => x !== id));
};

export const hasPlayed = (id: string): boolean => readList(PLAYED_KEY).includes(id);
export const markPlayed = (id: string): void => {
  if (!hasPlayed(id)) writeList(PLAYED_KEY, [...readList(PLAYED_KEY), id]);
};

/** Plays this finish now (over any screen). */
export function startFinish(id: string): void {
  playing = id;
  notify();
}

/** Nothing plays: it was left, or its screen is hidden (the sign-in screen, the grown-up area). */
export function stopFinish(): void {
  if (playing === null && onScreen === null) return;
  playing = null;
  onScreen = null;
  notify();
}

/** "Later", Back or Escape: these wait for the hub's tile, or the next sign-in. */
export function putOff(ids: readonly string[]): void {
  playing = null;
  onScreen = null;
  writeList(LATER_KEY, [...readList(LATER_KEY), ...ids]);
}

/** Its medal's button was pressed: nothing to remember any more. */
export function forgetFinish(id: string): void {
  if (playing === id) playing = null;
  if (onScreen === id) onScreen = null;
  without(PLAYED_KEY, id);
  without(LATER_KEY, id);
  notify();
}

/** Someone signed in: what was put off is asked about again. */
export function askAgain(): void {
  if (readList(LATER_KEY).length) writeList(LATER_KEY, []);
}

/** #/journey shows this journey (null: the screen closed without finishing it). */
export function journeyOnScreen(id: string | null): void {
  if (onScreen === id) return;
  onScreen = id;
  notify();
}

export interface FinishRecord {
  playing: string | null;
  onScreen: string | null;
  later: readonly string[];
}

/** What to show for the finishes waiting (`due`, oldest first): one playing, the question, or nothing. */
export function nextFinish<T extends { id: string }>(due: readonly T[], record: FinishRecord): { show: 'finish' | 'ask'; finish: T } | null {
  if (due.length === 0) return null;
  const going = due.find((j) => j.id === record.playing);
  if (going) return { show: 'finish', finish: going };
  // Finished in front of the reader: no question, and the oldest comes first.
  if (due.some((j) => j.id === record.onScreen)) return { show: 'finish', finish: due[0] };
  if (due.every((j) => record.later.includes(j.id))) return null;
  return { show: 'ask', finish: due[0] };
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === LATER_KEY || event.key === PLAYED_KEY) notify();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export const finishRecord = (): FinishRecord => ({ playing, onScreen, later: readList(LATER_KEY) });

/** finishRecord, re-rendering when it changes (here, or in another tab). */
export function useFinishRecord(): FinishRecord {
  useSyncExternalStore(subscribe, () => version, () => version);
  return finishRecord();
}

/** Tests: forget everything. */
export function resetFinishesForTests(): void {
  playing = null;
  onScreen = null;
  writeList(PLAYED_KEY, []);
  writeList(LATER_KEY, []);
  memory.clear();
}
