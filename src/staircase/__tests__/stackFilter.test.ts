import { afterEach, describe, expect, it } from 'vitest';
import { setPretendToday, todayLocal } from '../../lib/clock';
import { FAMILY, filterStack, inPeriod, stackCounts, stackPeriod, viewKey } from '../stackFilter';
import { stackItems, stackListText, stackMarkers, type StackItem } from '../stackItems';
import { SeenTracker, type SeenStorage } from '../stackSeen';

// The Bookstack's filters (src/staircase/stackFilter.ts): whose books and when they were read.

/** A confirmed read (confirmed as it was made); these piles have no re-reads, so reader|isbn is a unique id. */
const read = (reader_id: string, isbn: string, read_at: string) => ({ id: `${reader_id}|${isbn}`, reader_id, isbn, read_at, confirmed_at: null });
const readers = [
  { id: 'kid-a', avatar: '🦊' },
  { id: 'kid-b', avatar: '🐢' },
  { id: 'grown-c', avatar: '🦉' },
];
const placeholder = { title: 'A book', avatar: '📖' };
const build = (reads: ReturnType<typeof read>[]): StackItem[] => stackItems(reads, readers, (isbn) => `Book ${isbn}`, placeholder);

const household = build([
  read('kid-a', '001', '2025-03-10T09:00:00.000Z'),
  read('kid-b', '002', '2025-12-31T11:30:00.000Z'),
  read('grown-c', '003', '2026-01-02T20:00:00.000Z'),
  read('kid-a', '004', '2026-02-14T08:00:00.000Z'),
  read('kid-b', '004', '2026-11-03T08:00:00.000Z'),
  read('kid-a', '005', '2026-11-20T08:00:00.000Z'),
  read('grown-c', '006', '2026-12-01T12:00:00.000Z'),
]);

describe('stackPeriod: the filter row as a concrete period', () => {
  it('all time, this year and this month from today’s date', () => {
    expect(stackPeriod('all', '2026-12-06')).toEqual({ kind: 'all' });
    expect(stackPeriod('year', '2026-12-06')).toEqual({ kind: 'year', year: 2026 });
    expect(stackPeriod('month', '2026-12-06')).toEqual({ kind: 'month', year: 2026, month: 12 });
  });

  it('steps back whole periods across a year (for a later compare view)', () => {
    expect(stackPeriod('year', '2026-12-06', 2)).toEqual({ kind: 'year', year: 2024 });
    expect(stackPeriod('month', '2026-02-10', 1)).toEqual({ kind: 'month', year: 2026, month: 1 });
    expect(stackPeriod('month', '2026-02-10', 2)).toEqual({ kind: 'month', year: 2025, month: 12 });
    expect(stackPeriod('month', '2026-02-10', 14)).toEqual({ kind: 'month', year: 2024, month: 12 });
  });

  it('a date that can’t be read is all time', () => {
    expect(stackPeriod('month', 'soon')).toEqual({ kind: 'all' });
  });

  describe('follows the pretend date (developer tools)', () => {
    afterEach(() => setPretendToday(null));
    it('uses todayLocal, so a pretend 1 January is January', () => {
      const store = new Map<string, string>();
      globalThis.window = {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      } as unknown as Window & typeof globalThis;
      setPretendToday('2027-01-01');
      expect(todayLocal()).toBe('2027-01-01');
      expect(stackPeriod('month', todayLocal())).toEqual({ kind: 'month', year: 2027, month: 1 });
      expect(filterStack(household, FAMILY, stackPeriod('year', todayLocal()), 'UTC')).toEqual([]);
    });
  });
});

describe('inPeriod: in the household’s time zone, by the read’s own time', () => {
  it('1 January and 31 December belong to the year of the household’s clock, not UTC', () => {
    // 31 Dec 23:30 UTC is already 1 January in Tokyo, still 31 December in New York.
    const iso = '2025-12-31T23:30:00.000Z';
    expect(inPeriod(iso, { kind: 'year', year: 2026 }, 'Asia/Tokyo')).toBe(true);
    expect(inPeriod(iso, { kind: 'year', year: 2025 }, 'America/New_York')).toBe(true);
    expect(inPeriod(iso, { kind: 'year', year: 2026 }, 'America/New_York')).toBe(false);
    expect(inPeriod(iso, { kind: 'month', year: 2026, month: 1 }, 'Asia/Tokyo')).toBe(true);
    expect(inPeriod(iso, { kind: 'month', year: 2025, month: 12 }, 'UTC')).toBe(true);
  });

  it('month edges across a daylight saving change', () => {
    // London is on summer time (UTC+1) from 29 March 2026: 31 March 23:30 UTC is 1 April 00:30 there.
    expect(inPeriod('2026-03-31T23:30:00.000Z', { kind: 'month', year: 2026, month: 4 }, 'Europe/London')).toBe(true);
    expect(inPeriod('2026-03-31T23:30:00.000Z', { kind: 'month', year: 2026, month: 3 }, 'UTC')).toBe(true);
    // New York leaves summer time on 1 November 2026: 1 Nov 03:30 UTC is still 31 October (23:30 EDT).
    expect(inPeriod('2026-11-01T03:30:00.000Z', { kind: 'month', year: 2026, month: 10 }, 'America/New_York')).toBe(true);
    // ...and 1 Nov 05:30 UTC is 1 November (00:30 EST, after the change).
    expect(inPeriod('2026-11-01T05:30:00.000Z', { kind: 'month', year: 2026, month: 11 }, 'America/New_York')).toBe(true);
  });

  it('a time that can’t be read is in all time only', () => {
    expect(inPeriod('nope', { kind: 'all' }, 'UTC')).toBe(true);
    expect(inPeriod('nope', { kind: 'year', year: 2026 }, 'UTC')).toBe(false);
  });
});

describe('filterStack', () => {
  it('the whole family, all time, is the household’s pile itself', () => {
    expect(filterStack(household, FAMILY, { kind: 'all' }, 'UTC')).toBe(household);
  });

  it('Mine: only the reader’s own reads, child or grown-up (a book a sibling read too stays theirs)', () => {
    const mine = filterStack(household, 'kid-a', { kind: 'all' }, 'UTC');
    expect(mine.map((b) => b.isbn)).toEqual(['001', '004', '005']);
    expect(mine.every((b) => b.readerId === 'kid-a')).toBe(true);
    expect(filterStack(household, 'grown-c', { kind: 'all' }, 'UTC').map((b) => b.isbn)).toEqual(['003', '006']);
    expect(filterStack(household, 'kid-b', { kind: 'all' }, 'UTC').map((b) => b.key)).toEqual(['kid-b|002', 'kid-b|004']);
  });

  it('Year and Month: by the household’s calendar', () => {
    expect(filterStack(household, FAMILY, { kind: 'year', year: 2026 }, 'UTC').map((b) => b.isbn)).toEqual(['003', '004', '004', '005', '006']);
    expect(filterStack(household, FAMILY, { kind: 'month', year: 2026, month: 11 }, 'UTC').map((b) => b.isbn)).toEqual(['004', '005']);
    // 31 Dec 11:30 UTC is already 1 January (00:30) in Auckland, on summer time (UTC+13).
    expect(filterStack(household, FAMILY, { kind: 'year', year: 2026 }, 'Pacific/Auckland').map((b) => b.isbn)).toEqual(['002', '003', '004', '004', '005', '006']);
  });

  it('both filters together', () => {
    expect(filterStack(household, 'kid-a', { kind: 'month', year: 2026, month: 11 }, 'UTC').map((b) => b.isbn)).toEqual(['005']);
  });

  it('renumbers the view from 1 and keeps the household’s number', () => {
    const view = filterStack(household, FAMILY, { kind: 'year', year: 2026 }, 'UTC');
    expect(view.map((b) => b.step)).toEqual([1, 2, 3, 4, 5]);
    expect(view.map((b) => b.householdStep)).toEqual([3, 4, 5, 6, 7]);
    // The household's own items are left as they were.
    expect(household.map((b) => b.step)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('flags and the screen reader list count within the view', () => {
    const many = build(Array.from({ length: 30 }, (_, i) => read(i % 2 ? 'kid-b' : 'kid-a', `9${String(i).padStart(3, '0')}`, `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00.000Z`)));
    const mine = filterStack(many, 'kid-b', { kind: 'all' }, 'UTC');
    expect(mine).toHaveLength(15);
    const { flags } = stackMarkers(mine, 'UTC', { locale: 'en', first: 'First book!', number: '#{count}' });
    expect(flags).toEqual([
      { index: 0, text: 'First book!' },
      { index: 9, text: '#10' },
    ]);
    // Its tenth book is the household's 20th.
    expect(mine[9].householdStep).toBe(20);
    expect(stackListText(mine[9], 'Pip', 'UTC', { locale: 'en', template: 'Book #{step}, {title}, read by {reader}, {date}' })).toBe(
      'Book #10, Book 9019, read by Pip, January 20, 2026',
    );
  });

  it('a view with nothing in it is empty (no crash)', () => {
    expect(filterStack(household, FAMILY, { kind: 'month', year: 2026, month: 6 }, 'UTC')).toEqual([]);
    expect(filterStack(household, 'nobody', { kind: 'all' }, 'UTC')).toEqual([]);
    expect(filterStack([], FAMILY, { kind: 'year', year: 2026 }, 'UTC')).toEqual([]);
  });
});

describe('viewKey', () => {
  it('names each view, so a filter change is never taken for new books', () => {
    expect(viewKey(FAMILY, { kind: 'all' })).toBe('family|all');
    expect(viewKey('kid-a', { kind: 'year', year: 2026 })).toBe('kid-a|2026');
    expect(viewKey('kid-a', { kind: 'month', year: 2026, month: 12 })).toBe('kid-a|2026-12');
    expect(viewKey(FAMILY, { kind: 'month', year: 2026, month: 1 })).not.toBe(viewKey(FAMILY, { kind: 'year', year: 2026 }));
  });
});

describe('the seen count stays the household’s', () => {
  function memory(): SeenStorage & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  }

  it('leaving on Month stores the whole pile’s count, so the next visit drops nothing', () => {
    const storage = memory();
    const tracker = new SeenTracker(storage, 'kid-a');
    expect(tracker.open(household.length - 2, false).kind).toBe('first');
    // Two new books since: they fall.
    const visit = new SeenTracker(storage, 'kid-a');
    expect(visit.open(stackCounts(household, household).seen, false)).toEqual({ kind: 'drop', count: 2 });
    // The reader picks Month (two books), then leaves.
    const month = filterStack(household, FAMILY, { kind: 'month', year: 2026, month: 11 }, 'UTC');
    const counts = stackCounts(household, month);
    expect(counts).toEqual({ seen: 7, shown: 2 });
    visit.record(counts.seen);
    expect(storage.data.get('library-card:stack-seen:kid-a')).toBe('v2:7');
    expect(new SeenTracker(storage, 'kid-a').open(household.length, false)).toEqual({ kind: 'none', count: 0 });
  });
});
