import { describe, expect, it } from 'vitest';
import { isAppStorageKey } from '../../grownups/helpers';
import { STACK_SOUNDS_KEY } from '../soundSetting';
import { MAX_DROP, SEEN_PREFIX, SEEN_VERSION, SeenTracker, arrival, newBooks, parseSeen, pretendAway, seenKey, seenValue, type SeenStorage } from '../stackSeen';

// "Since your last visit" on the Family Staircase (src/staircase/stackSeen.ts).

function memory(): SeenStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('the stored count', () => {
  it('is kept per reader under the app’s prefix, so "Reset this device" clears it (as it does the sound switch)', () => {
    expect(seenKey('kid-1')).toBe('library-card:stack-seen:kid-1');
    expect(SEEN_PREFIX.startsWith('library-card:')).toBe(true);
    expect(isAppStorageKey(seenKey('kid-1'))).toBe(true);
    expect(isAppStorageKey(STACK_SOUNDS_KEY)).toBe(true);
  });

  it('reads a count, a "behind" request, or nothing usable', () => {
    expect(parseSeen(null)).toBeNull();
    expect(parseSeen('v2:12')).toEqual({ seen: 12 });
    expect(parseSeen(' v2:0 ')).toEqual({ seen: 0 });
    expect(parseSeen('v2:-5')).toEqual({ behind: 5 });
    expect(parseSeen('')).toBeNull();
    expect(parseSeen('v2:')).toBeNull();
    expect(parseSeen('v2:abc')).toBeNull();
    expect(parseSeen('v2:1.5')).toBeNull();
    expect(parseSeen('v3:12')).toBeNull();
    expect(seenValue(12)).toBe('v2:12');
    expect(seenValue(-3)).toBe('v2:0');
    expect(SEEN_VERSION).toBe('v2:');
  });

  it('a count saved before 1.34.0 (a bare number, one book per reader + book) is a first visit', () => {
    expect(parseSeen('12')).toBeNull();
    expect(parseSeen('0')).toBeNull();
    expect(parseSeen('-5')).toBeNull();
  });
});

describe('arrival: what falls when the screen opens', () => {
  it('first visit on this device: nothing falls', () => {
    expect(arrival(40, null, false)).toEqual({ kind: 'first', count: 0 });
  });

  it('nothing new, or the pile shrank: nothing falls', () => {
    expect(arrival(40, { seen: 40 }, false)).toEqual({ kind: 'none', count: 0 });
    expect(arrival(38, { seen: 40 }, false)).toEqual({ kind: 'none', count: 0 });
  });

  it('new books fall: the newest ones', () => {
    expect(arrival(43, { seen: 40 }, false)).toEqual({ kind: 'drop', count: 3 });
    expect(arrival(48, { seen: 40 }, false)).toEqual({ kind: 'drop', count: 8 });
    expect(arrival(49, { seen: 40 }, false)).toEqual({ kind: 'drop', count: 9 });
    expect(newBooks(43, 3)).toEqual({ start: 40, end: 43 });
    expect(newBooks(2, 5)).toEqual({ start: 0, end: 2 });
  });

  it('more than 40: shown in place with a highlight; exactly 40 still fall', () => {
    expect(MAX_DROP).toBe(40);
    expect(arrival(80, { seen: 40 }, false)).toEqual({ kind: 'drop', count: 40 });
    expect(arrival(81, { seen: 40 }, false)).toEqual({ kind: 'highlight', count: 41 });
  });

  it('reduced motion: nothing falls, the new books are highlighted', () => {
    expect(arrival(43, { seen: 40 }, true)).toEqual({ kind: 'highlight', count: 3 });
    expect(arrival(43, null, true)).toEqual({ kind: 'first', count: 0 });
  });

  it('"Pretend I’ve been away" before a first visit: that many behind the pile', () => {
    expect(arrival(40, { behind: 3 }, false)).toEqual({ kind: 'drop', count: 3 });
    expect(arrival(2, { behind: 5 }, false)).toEqual({ kind: 'drop', count: 2 });
  });
});

describe('when the count is written', () => {
  it('first visit, nothing new and highlights: straight away', () => {
    const store = memory();
    new SeenTracker(store, 'r').open(12, false);
    expect(store.data.get(seenKey('r'))).toBe('v2:12');
    expect(new SeenTracker(store, 'r').open(12, false).kind).toBe('none');
    store.data.set(seenKey('r'), 'v2:2');
    expect(new SeenTracker(store, 'r').open(60, false).kind).toBe('highlight');
    expect(store.data.get(seenKey('r'))).toBe('v2:60');
  });

  it('a drop: only when it ends, the reader leaves or the page is hidden (the pile as it is then)', () => {
    const store = memory();
    store.data.set(seenKey('r'), 'v2:10');
    const visit = new SeenTracker(store, 'r');
    expect(visit.open(13, false)).toEqual({ kind: 'drop', count: 3 });
    expect(store.data.get(seenKey('r'))).toBe('v2:10');
    expect(visit.done).toBe(false);
    // Hidden half way (or the drop ends, or the reader leaves): recorded, with any live arrivals.
    visit.record(14);
    expect(store.data.get(seenKey('r'))).toBe('v2:14');
    expect(visit.done).toBe(true);
    // The next visit has nothing new.
    expect(new SeenTracker(store, 'r').open(14, false).kind).toBe('none');
  });

  it('each reader has their own count', () => {
    const store = memory();
    store.data.set(seenKey('a'), 'v2:5');
    expect(new SeenTracker(store, 'a').open(8, false).count).toBe(3);
    expect(new SeenTracker(store, 'b').open(8, false).kind).toBe('first');
  });

  it('release day: an old count drops nothing (re-reads joining the pile are not new), then counts the new way', () => {
    const store = memory();
    // 120 reader + book pairs seen before 1.34.0; the pile now has 175 books (55 past re-reads).
    store.data.set(seenKey('r'), '120');
    const visit = new SeenTracker(store, 'r');
    expect(visit.open(175, false)).toEqual({ kind: 'first', count: 0 });
    expect(store.data.get(seenKey('r'))).toBe('v2:175');
    // Next visit: two new reads (one a re-read) fall.
    expect(new SeenTracker(store, 'r').open(177, false)).toEqual({ kind: 'drop', count: 2 });
    // An old count that happens to be 41+ behind is still not a highlight.
    store.data.set(seenKey('q'), '3');
    expect(new SeenTracker(store, 'q').open(400, false).kind).toBe('first');
  });

  it('a version 2 count drops up to MAX_DROP new books, and only highlights more', () => {
    const store = memory();
    store.data.set(seenKey('r'), seenValue(100));
    expect(new SeenTracker(store, 'r').open(100 + MAX_DROP, false)).toEqual({ kind: 'drop', count: MAX_DROP });
    store.data.set(seenKey('r'), seenValue(100));
    const many = new SeenTracker(store, 'r');
    expect(many.open(100 + MAX_DROP + 1, false)).toEqual({ kind: 'highlight', count: MAX_DROP + 1 });
    expect(store.data.get(seenKey('r'))).toBe(seenValue(100 + MAX_DROP + 1));
  });

  it('without storage nothing breaks (and nothing is remembered)', () => {
    const broken: SeenStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(new SeenTracker(broken, 'r').open(5, false).kind).toBe('first');
    expect(new SeenTracker(null, 'r').open(5, false).kind).toBe('first');
  });

  it('"Pretend I’ve been away" sets the count back (never below 0), or asks for that many next time', () => {
    const store = memory();
    store.data.set(seenKey('r'), 'v2:10');
    pretendAway(store, 'r', 3);
    expect(store.data.get(seenKey('r'))).toBe('v2:7');
    pretendAway(store, 'r', 50);
    expect(store.data.get(seenKey('r'))).toBe('v2:0');
    pretendAway(store, 'new', 4);
    expect(store.data.get(seenKey('new'))).toBe('v2:-4');
    pretendAway(store, 'new', 2);
    expect(store.data.get(seenKey('new'))).toBe('v2:-6');
  });
});
