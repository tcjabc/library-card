import { describe, expect, it, vi } from 'vitest';
import { FORGET_MS, PAGE_LOOKUPS_KEY, REST_MS, nextLookup, readMemory, runPageLookups, type PageLookupDeps } from '../pageLookups';

const NOW = Date.parse('2026-12-28T10:00:00Z');
const [A, B, C] = ['9780000000002', '9780000000019', '9780000000026'];

/** A household's books without a count, a pretend web and a device's storage. */
function setUp(isbns: string[], answers: Record<string, number | null | Error> = {}) {
  const box = new Map<string, string>();
  const missing = [...isbns];
  const saved: { isbn: string; pages: number }[][] = [];
  const asked: string[] = [];
  const controller = new AbortController();
  const clock = { now: NOW };
  const pauses: number[] = [];
  const deps: PageLookupDeps = {
    store: {
      listBooksWithoutPages: async () => missing.map((isbn) => ({ isbn, at: '2026-01-01T00:00:00.000Z' })),
      savePagesFound: async (entries) => {
        saved.push([...entries]);
        for (const { isbn } of entries) missing.splice(missing.indexOf(isbn), 1);
        return entries.length;
      },
    },
    signal: controller.signal,
    fetch: async (source, isbn) => {
      asked.push(`${source} ${isbn}`);
      const answer = answers[`${source} ${isbn}`] ?? null;
      if (answer instanceof Error) throw answer;
      return answer;
    },
    known: () => null,
    storage: { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v) },
    now: () => clock.now,
    pause: async (ms) => void pauses.push(ms),
  };
  return { deps, asked, saved, missing, controller, clock, pauses, memory: () => readMemory(deps.storage!, clock.now) };
}

describe('looking up page counts', () => {
  it('asks Open Library about every book first, then Google about the ones it has no count for, with a pause between each', async () => {
    const s = setUp([A, B, C], { [`openlibrary ${A}`]: 32, [`google ${B}`]: 40 });
    await runPageLookups(s.deps);
    expect(s.asked).toEqual([`openlibrary ${A}`, `openlibrary ${B}`, `openlibrary ${C}`, `google ${B}`, `google ${C}`]);
    expect(s.saved.flat()).toEqual([{ isbn: A, pages: 32 }, { isbn: B, pages: 40 }]);
    expect(s.pauses.length).toBeGreaterThanOrEqual(4);
    expect(s.pauses.every((ms) => ms >= 3000)).toBe(true);
  });

  it('remembers "nobody knows" for 30 days', async () => {
    const s = setUp([A]);
    await runPageLookups(s.deps);
    expect(s.asked).toHaveLength(2);
    s.clock.now += FORGET_MS - 1;
    await runPageLookups(s.deps);
    expect(s.asked).toHaveLength(2);
    s.clock.now += 2;
    await runPageLookups(s.deps);
    expect(s.asked).toHaveLength(4);
  });

  it('stops for a day after a 429, keeping what it found; the books Open Library knows are not held up', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const answers: Record<string, number | null | Error> = { [`google ${A}`]: new Error('HTTP 429 from www.googleapis.com'), [`openlibrary ${B}`]: 50 };
    const s = setUp([A, B, C], answers);
    await runPageLookups(s.deps);
    expect(s.asked).toEqual([`openlibrary ${A}`, `openlibrary ${B}`, `openlibrary ${C}`, `google ${A}`]);
    expect(s.saved.flat()).toEqual([{ isbn: B, pages: 50 }]);
    s.clock.now += REST_MS - 1;
    await runPageLookups(s.deps);
    expect(s.asked).toHaveLength(4);
    // A day on it carries on where it was, and the refusal wasn't taken for "no count".
    s.clock.now += 1;
    answers[`google ${A}`] = 60;
    await runPageLookups(s.deps);
    expect(s.asked.slice(4)).toEqual([`google ${A}`, `google ${C}`]);
    expect(s.saved.flat()).toHaveLength(2);
  });

  it('going offline or leaving the app stops it without a day’s wait', async () => {
    const s = setUp([A, B]);
    await runPageLookups({
      ...s.deps,
      fetch: async () => {
        s.controller.abort();
        throw new Error('aborted');
      },
    });
    expect(s.memory()).toEqual({ failedAt: null, none: { openlibrary: {}, google: {} } });
    await runPageLookups(s.deps); // still aborted: nothing is asked
    expect(s.asked).toEqual([]);
  });

  it('never asks about a book without an ISBN, and keeps a count this device already has without asking', async () => {
    const s = setUp(['noisbn-x', A]);
    await runPageLookups({ ...s.deps, known: (isbn) => (isbn === A ? 24 : null) });
    expect(s.asked).toEqual([]);
    expect(s.saved).toEqual([[{ isbn: A, pages: 24 }]]);
  });

  it('a book added meanwhile is asked about next', async () => {
    const s = setUp([A, B]);
    let changed = false;
    const fetch = s.deps.fetch!;
    await runPageLookups({
      ...s.deps,
      changed: () => changed && !(changed = false),
      fetch: async (...args) => {
        if (args[1] === A && args[0] === 'openlibrary') {
          s.missing.unshift(C);
          changed = true;
        }
        return fetch(...args);
      },
    });
    expect(s.asked.slice(0, 3)).toEqual([`openlibrary ${A}`, `openlibrary ${C}`, `openlibrary ${B}`]);
  });

  it('unreadable or future memory counts as none', () => {
    const read = (text: string) => readMemory({ getItem: () => text, setItem: () => undefined }, NOW);
    const empty = { failedAt: null, none: { openlibrary: {}, google: {} } };
    expect(PAGE_LOOKUPS_KEY.startsWith('library-card:')).toBe(true); // "Reset this device" clears it
    for (const text of ['nope', 'null', '3', '{"none":5}', JSON.stringify({ failedAt: NOW + 5, none: { google: { [A]: NOW + 5 } } })]) expect(read(text)).toEqual(empty);
    expect(nextLookup([], empty.none)).toBeNull();
  });
});
