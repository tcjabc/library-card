import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocalStore, type LocalDataStore } from '../adapters/local';
import { journeyProgress } from '../../journeys/progress';
import { FAMILY, filterStack, stackCounts } from '../../staircase/stackFilter';
import { stackItems } from '../../staircase/stackItems';

// The hub's "N books read together" and the Bookstack's pile on what a real local store returns
// (1.34.0): one pile book per confirmed read, re-reads included, and the tile counts the same.
// Journeys count the same reads per reader since the journey started, by read time (1.50.0); the
// first-read count (countReadsSince) is unchanged. It lives here because only src/data may open the adapter.

const BOOKS = ['9780000000002', '9780000000019', '9780000000026', '9780000000033'];

let store: LocalDataStore;
let dbName: string;

beforeEach(async () => {
  dbName = `bookstack-count-test-${crypto.randomUUID()}`;
  store = await createLocalStore(dbName);
});

afterEach(async () => {
  await store.close();
  indexedDB.deleteDatabase(dbName);
});

/** What the hub tile shows and what the Bookstack draws, as the screens load them. */
async function tileAndPile(householdId: string) {
  const [tile, events, readers] = await Promise.all([
    store.countHouseholdReads(householdId),
    store.listHouseholdReadEvents(householdId),
    store.listReaders(householdId),
  ]);
  const all = stackItems(events, readers, () => 'A book', { title: 'A book', avatar: '📖' });
  const family = filterStack(all, FAMILY, { kind: 'all' }, 'UTC');
  return { tile, all, header: stackCounts(all, family).shown };
}

describe('the hub tile and the Bookstack count the same reads', () => {
  it('on a household with re-reads, pending reads, a read confirmed later, a grown-up and another household', async () => {
    const household = await store.getCurrentHousehold();
    const kid = await store.createReader({ household_id: household.id, display_name: 'Kid', avatar: '🦊' });
    const sib = await store.createReader({ household_id: household.id, display_name: 'Sib', avatar: '🐢' });
    const grown = await store.createReader({ household_id: household.id, display_name: 'Grown-up', avatar: '🦉', kind: 'grown_up' });
    const other = await store.testOnlyAddHousehold('other', 'Other');
    const stranger = await store.createReader({ household_id: other.id, display_name: 'Stranger', avatar: '🐙' });

    const journey = await store.startJourney(kid.id, 'ocean_deep', '2026-01-01T00:00:00Z');
    // The kid: three books, one read four times.
    for (const day of ['02', '05', '09', '12']) await store.markRead(kid.id, BOOKS[0], `2026-01-${day}T18:00:00Z`);
    await store.markRead(kid.id, BOOKS[1], '2026-01-03T18:00:00Z');
    await store.markRead(kid.id, BOOKS[2], '2026-01-04T18:00:00Z');
    // A sibling read the same title, twice; a grown-up once.
    await store.markRead(sib.id, BOOKS[0], '2026-01-06T18:00:00Z');
    await store.markRead(sib.id, BOOKS[0], '2026-01-07T18:00:00Z');
    await store.markRead(grown.id, BOOKS[3], '2026-01-08T20:00:00Z');
    // Waiting for a grown-up: a new book and a re-read.
    const waiting = await store.markRead(kid.id, BOOKS[3], '2026-01-10T18:00:00Z', { status: 'pending' });
    await store.markRead(sib.id, BOOKS[0], '2026-01-11T18:00:00Z', { status: 'pending' });
    await store.markRead(stranger.id, BOOKS[0], '2026-01-05T18:00:00Z');

    let { tile, all, header } = await tileAndPile(household.id);
    expect(all).toHaveLength(9);
    expect([tile, header]).toEqual([9, 9]);
    expect(new Set(all.map((i) => i.key)).size).toBe(9);
    expect(all.filter((i) => i.readerId === kid.id && i.isbn === BOOKS[0]).map((i) => i.readNumber)).toEqual([1, 2, 3, 4]);
    // Journeys (1.50.0): the kid's six confirmed reads, re-reads included; the pending read not yet.
    const steps = async () => journeyProgress(await store.listReadEventsSince(kid.id, journey.started_at), journey.started_at, 10);
    expect(await steps()).toBe(6);
    // Books by first read stay as they were.
    expect(await store.countReadsSince(kid.id, journey.started_at)).toBe(3);

    // The pending read is confirmed: it counts now, on top of the pile, and is a journey step from when it was read.
    await store.confirmRead(waiting!.id, grown.id);
    ({ tile, all, header } = await tileAndPile(household.id));
    expect([tile, header, all.length]).toEqual([10, 10, 10]);
    expect(all[all.length - 1].key).toBe(waiting!.id);
    expect(all[all.length - 1].readAt).toBe('2026-01-10T18:00:00.000Z');
    expect(await store.countReadsSince(kid.id, journey.started_at)).toBe(4);
    expect(await steps()).toBe(7);

    // Undo the kid's latest re-read: one fewer on both.
    await store.undoLatestRead(kid.id, BOOKS[0]);
    ({ tile, all } = await tileAndPile(household.id));
    expect([tile, all.length]).toEqual([9, 9]);
    expect(await store.countReadsSince(kid.id, journey.started_at)).toBe(4);
    expect(await steps()).toBe(6);

    // A reader who is deleted takes their reads with them, from both.
    await store.deleteReader(sib.id);
    ({ tile, all } = await tileAndPile(household.id));
    expect([tile, all.length]).toEqual([7, 7]);

    // The other household's count is its own.
    const elsewhere = await tileAndPile(other.id);
    expect([elsewhere.tile, elsewhere.all.length]).toEqual([1, 1]);
  });
});
