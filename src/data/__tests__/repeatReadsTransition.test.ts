import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocalStore, type LocalDataStore } from '../adapters/local';
import { customJourneyRef } from '../DataStore';
import { ensureCelebrationList, getCelebrated, markCelebrated, nextCelebration, resetCelebrationsForTests } from '../../journeys/celebration';
import { checkJourneyCompletion } from '../../journeys/completion';
import { finalePlan, finaleStep, initialFinale } from '../../journeys/finale';
import { dueNote, firstReadMoments, journeyMoments } from '../../notes/due';
import { loadJourneyStatus } from '../../screens/journeys/useJourneyStatus';

// 1.50.0: journeys count every confirmed read since they started, re-reads included. What a
// household made under the old rule (first reads only) sees after updating: in-progress journeys
// jump forward, one that now has enough reads completes once and celebrates once per device, its
// parent note shows once, a finished journey is left as it was, and changing journey still works.
// A made-up household; here because only src/data may open the adapter.

const START = '2026-03-01T00:00:00.000Z';
const book = (n: number) => `97800000002${String(n).padStart(2, '0')}`;
const day = (d: number, h = 18) => `2026-03-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`;

let store: LocalDataStore;
let dbName: string;

beforeEach(async () => {
  dbName = `repeat-reads-${crypto.randomUUID()}`;
  store = await createLocalStore(dbName);
  resetCelebrationsForTests();
});

afterEach(async () => {
  resetCelebrationsForTests();
  await store.close();
  indexedDB.deleteDatabase(dbName);
});

/** The old rule: books first read since the start (what 1.49.0 showed). */
const oldProgress = async (readerId: string, startedAt: string, steps: number) => Math.min(steps, await store.countReadsSince(readerId, startedAt));
const progress = async (readerId: string) => (await loadJourneyStatus(store, readerId))?.progress;

async function makeHousehold() {
  const household = await store.getCurrentHousehold();
  const reader = (display_name: string, kind: 'child' | 'grown_up' = 'child') =>
    store.createReader({ household_id: household.id, display_name, avatar: '🦊', kind });
  const [robin, sky, jo, lee, sam, grown] = await Promise.all([reader('Robin'), reader('Sky'), reader('Jo'), reader('Lee'), reader('Sam'), reader('Grown-up', 'grown_up')]);

  // Sam finished Ocean Deep (5 books) before the update.
  await store.startJourney(sam.id, 'ocean_deep', '2026-02-01T00:00:00.000Z');
  for (let i = 0; i < 5; i++) await store.markRead(sam.id, book(i), `2026-02-0${i + 2}T18:00:00.000Z`);
  expect((await checkJourneyCompletion(store, sam.id))?.completed_at).toBeTruthy();

  // Robin, Ocean Deep (5): one book read before the start, a book read twice since, another once, and one waiting for a grown-up.
  await store.markRead(robin.id, book(0), '2026-02-20T18:00:00.000Z');
  await store.startJourney(robin.id, 'ocean_deep', START);
  await store.markRead(robin.id, book(1), day(2));
  await store.markRead(robin.id, book(1), day(4));
  await store.markRead(robin.id, book(2), day(3));
  const waiting = await store.markRead(robin.id, book(3), day(5), { how: 'self', status: 'pending' });

  // Sky, Redwood Tree (8): three favourites, three times each (9 reads), so it completes from the jump.
  await store.startJourney(sky.id, 'redwood_tree', START);
  for (const [n, d] of [[4, 2], [5, 3], [6, 4], [4, 5], [5, 6], [6, 7], [4, 8], [5, 9], [6, 10]]) await store.markRead(sky.id, book(n), day(d));

  // Jo changed journey: Ocean Deep from February (two reads), then Skyscraper (12) from March.
  await store.startJourney(jo.id, 'ocean_deep', '2026-02-01T00:00:00.000Z');
  await store.markRead(jo.id, book(7), '2026-02-03T18:00:00.000Z');
  await store.markRead(jo.id, book(8), '2026-02-04T18:00:00.000Z');
  const switched = await store.startJourney(jo.id, 'skyscraper', START);
  await store.markRead(jo.id, book(7), day(2));
  await store.markRead(jo.id, book(7), day(3));
  await store.markRead(jo.id, book(9), day(4));

  // Lee, a custom journey of 4 raised to 10: one book six times.
  const custom = await store.createCustomJourney({ household_id: household.id, theme: 'rocket_through_space', steps: 4, name: 'Long climb' });
  await store.startJourney(lee.id, customJourneyRef(custom.id), START);
  await store.updateCustomJourney(custom.id, { steps: 10 });
  for (let d = 2; d <= 7; d++) await store.markRead(lee.id, book(10), day(d));

  // The grown-up, on Ocean Deep: one book three times.
  await store.startJourney(grown.id, 'ocean_deep', START);
  for (const d of [2, 3, 4]) await store.markRead(grown.id, book(11), day(d));

  // A note for Sky's next finished journey, written before the update.
  const note = await store.createNote({ household_id: household.id, target: sky.id, trigger: 'journey_done', text: 'Well climbed' });
  return { household, robin, sky, jo, lee, sam, grown, waiting: waiting!, switched, note };
}

describe('updating to 1.50.0 on a household with re-reads', () => {
  it('progress jumps; the journey that now has enough reads completes once, celebrates once per device and shows its note once', async () => {
    const h = await makeHousehold();
    // This device's celebrated list as 1.49.0 left it: Sam's completion, already celebrated.
    await ensureCelebrationList(store);
    const samHistory = JSON.stringify(await store.listJourneyHistory(h.sam.id));
    const preUpdateList = [...getCelebrated()!];

    // Before (the old rule) and after (1.50.0).
    expect([
      await oldProgress(h.robin.id, START, 5),
      await oldProgress(h.sky.id, START, 8),
      await oldProgress(h.jo.id, START, 12),
      await oldProgress(h.lee.id, START, 10),
      await oldProgress(h.grown.id, START, 5),
    ]).toEqual([2, 3, 1, 1, 1]);
    expect([await progress(h.robin.id), await progress(h.sky.id), await progress(h.jo.id), await progress(h.lee.id), await progress(h.grown.id)]).toEqual([3, 8, 3, 6, 3]);
    // The track: a re-read puts the same cover on two steps; the pending read is not on it.
    expect((await loadJourneyStatus(store, h.robin.id))?.filled.map((f) => f.isbn)).toEqual([book(1), book(2), book(1)]);

    // Sky's note isn't due before the journey is finished.
    const noteDue = async () => {
      const due = dueNote(await store.listNotesForReader(h.sky.id), {
        after_book: firstReadMoments(await store.listReadEvents(h.sky.id)),
        journey_done: journeyMoments(await store.listJourneyHistory(h.sky.id)),
      });
      return due?.note.trigger === 'journey_done' ? due.note.id : null;
    };
    expect(await noteDue()).toBeNull();

    // The checks that run on opening the journey screen, reading or confirming: twice for everyone.
    const readers = [h.robin, h.sky, h.jo, h.lee, h.sam, h.grown];
    const completed: string[] = [];
    for (let round = 0; round < 2; round++) {
      for (const r of readers) await checkJourneyCompletion(store, r.id, (_, journeyId) => completed.push(`${r.display_name}:${journeyId}`));
    }
    expect(completed).toEqual(['Sky:redwood_tree']);
    expect(await store.countCompletedJourneys(h.sky.id)).toEqual({ redwood_tree: 1 });
    expect(await store.getActiveJourney(h.sky.id)).toBeNull();
    for (const r of [h.robin, h.jo, h.lee, h.grown]) expect(await store.getActiveJourney(r.id)).not.toBeNull();

    // Sam's finished journey is unchanged, and nothing else of Sam's completes.
    expect(JSON.stringify(await store.listJourneyHistory(h.sam.id))).toBe(samHistory);
    // Jo's abandoned Ocean Deep (2 reads in February + 3 since) stays abandoned.
    const joHistory = await store.listJourneyHistory(h.jo.id);
    expect(joHistory.map((j) => [j.journey_id, j.completed_at === null, j.abandoned_at === null])).toEqual([
      ['skyscraper', true, true],
      ['ocean_deep', true, false],
    ]);

    // This device: Sky's celebration plays once (the finale, then the party), Sam's never again.
    const skyDone = (await store.listJourneyHistory(h.sky.id)).find((j) => j.completed_at)!;
    expect(nextCelebration(await store.listJourneyHistory(h.sam.id), getCelebrated()!)).toBeNull();
    expect(nextCelebration(await store.listJourneyHistory(h.sky.id), getCelebrated()!)?.id).toBe(skyDone.id);
    const plan = finalePlan({ hasScene: true, decor: 'full', reducedMotion: false });
    const playing = finaleStep(initialFinale(plan), 'start', plan);
    expect([initialFinale(plan).phase, playing.phase, finaleStep(playing, 'end', plan).phase]).toEqual(['waiting', 'playing', 'party']);
    markCelebrated(skyDone.id);
    expect(nextCelebration(await store.listJourneyHistory(h.sky.id), getCelebrated()!)).toBeNull();

    // The note shows once: due now, then not after Sky has seen it.
    expect(await noteDue()).toBe(h.note.id);
    await store.markNoteSeen(h.note.id, h.sky.id);
    expect(await noteDue()).toBeNull();

    // Sky goes on to finish Ocean Deep too, before using another device.
    await store.startJourney(h.sky.id, 'ocean_deep', '2026-03-20T00:00:00.000Z');
    for (const d of [21, 22, 23, 24, 25]) await store.markRead(h.sky.id, book(4), day(d));
    expect((await checkJourneyCompletion(store, h.sky.id))?.journey_id).toBe('ocean_deep');
    expect(await noteDue()).toBeNull(); // no unseen journey note left

    // Another device, its list as 1.49.0 left it: both of Sky's completions, oldest first, once each.
    resetCelebrationsForTests();
    preUpdateList.forEach(markCelebrated);
    const order: string[] = [];
    for (let next = nextCelebration(await store.listJourneyHistory(h.sky.id), getCelebrated()!); next; next = nextCelebration(await store.listJourneyHistory(h.sky.id), getCelebrated()!)) {
      order.push(next.journey_id);
      markCelebrated(next.id);
    }
    expect(order).toEqual(['redwood_tree', 'ocean_deep']);
    expect(nextCelebration(await store.listJourneyHistory(h.sam.id), getCelebrated()!)).toBeNull();
  });

  it('a pending read moves a journey on only when a grown-up confirms it, from when it was read', async () => {
    const h = await makeHousehold();
    expect(await progress(h.robin.id)).toBe(3);
    await store.confirmRead(h.waiting.id, h.grown.id);
    expect(await progress(h.robin.id)).toBe(4);
    const filled = (await loadJourneyStatus(store, h.robin.id))!.filled;
    expect(filled.map((f) => [f.isbn, f.read_at])).toEqual([
      [book(1), day(2)],
      [book(2), day(3)],
      [book(1), day(4)],
      [book(3), day(5)],
    ]);
    // A grown-up's journey counts too.
    await store.markRead(h.grown.id, book(11), day(9));
    await store.markRead(h.grown.id, book(12), day(10));
    expect((await checkJourneyCompletion(store, h.grown.id))?.journey_id).toBe('ocean_deep');
  });

  it('"Change journey" still works: the old one is stopped, the new one counts only reads since it started', async () => {
    const h = await makeHousehold();
    const before = await store.getActiveJourney(h.robin.id);
    const next = await store.startJourney(h.robin.id, 'skyscraper', '2026-03-10T00:00:00.000Z');
    const history = await store.listJourneyHistory(h.robin.id);
    expect(history.find((j) => j.id === before!.id)?.abandoned_at).not.toBeNull();
    expect((await store.getActiveJourney(h.robin.id))?.id).toBe(next.id);
    expect(await progress(h.robin.id)).toBe(0);
    await store.markRead(h.robin.id, book(1), day(11)); // a third read of a book counted on the old journey
    expect(await progress(h.robin.id)).toBe(1);
    expect(await checkJourneyCompletion(store, h.robin.id)).toBeNull();
    // Jo's Skyscraper counts the March reads only, the re-read of a February book included.
    expect((await loadJourneyStatus(store, h.jo.id))?.filled.map((f) => f.isbn)).toEqual([book(7), book(7), book(9)]);
    expect((await store.getActiveJourney(h.jo.id))?.id).toBe(h.switched.id);
  });
});
