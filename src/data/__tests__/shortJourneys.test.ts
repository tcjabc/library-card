import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatStamp } from '../../sync/vendor/sync-core.js';
import { createLocalStore, type LocalDataStore } from '../adapters/local';
import { customJourneyRef, HOUSEHOLD_ID, MIN_CUSTOM_JOURNEY_STEPS, standardJourneyId } from '../DataStore';
import { recordToRow, validate } from '../sync/schema';
import PostersSection from '../../grownups/cards/PostersSection';
import { JourneyPoster } from '../../grownups/cards/JourneyPoster';
import { formProblem, lengthRange } from '../../grownups/journeys/customJourneyRules';
import { nextCelebration, resetCelebrationsForTests } from '../../journeys/celebration';
import { checkJourneyCompletion } from '../../journeys/completion';
import { getJourney } from '../../journeys/journeys';
import { loadJourney, MIN_NEW_JOURNEY_STEPS, STANDARD_PRESETS } from '../../journeys/resolve';
import { StartJourneySheet } from '../../screens/journeys/StartJourneySheet';
import { PrintRoot } from '../../ui/print/PrintRoot';
import { loadJourneyStatus } from '../../screens/journeys/useJourneyStatus';

// 1.55.0: 5 books is the shortest journey offered; journeys of 3 and 4 that exist go on working.

const pickers = vi.hoisted(() => [] as { min: number; max: number; presets: readonly number[] }[]);
vi.mock('../../ui/LengthPicker', () => ({
  LengthPicker: (props: (typeof pickers)[number]) => {
    pickers.push(props);
    return null;
  },
}));

describe('a new journey of 3 or 4 books can’t be chosen', () => {
  it('5 is the shortest offered, apart from the data’s own rule, which stays 3', () => {
    expect([MIN_NEW_JOURNEY_STEPS, MIN_CUSTOM_JOURNEY_STEPS]).toEqual([5, 3]);
    expect(Math.min(...STANDARD_PRESETS)).toBe(5);
  });

  it('when starting one', () => {
    pickers.length = 0;
    renderToStaticMarkup(createElement(StartJourneySheet, { reader: { kind: 'grown_up' }, journey: getJourney('redwood_tree')!, stops: null, busy: false, onStart: () => {}, onClose: () => {} }));
    expect(pickers.map((p) => [p.min, p.max])).toEqual([[5, 30]]);
  });

  it('for a poster', () => {
    pickers.length = 0;
    renderToStaticMarkup(createElement(PrintRoot, null, createElement(PostersSection, { store: {} as never, householdId: HOUSEHOLD_ID })));
    expect(pickers.map((p) => [p.min, p.max])).toEqual([[5, 30]]);
  });

  it('for one of the household’s own', () => {
    expect(lengthRange(null)).toEqual({ min: 5, max: 30 });
    for (const steps of [3, 4]) expect(formProblem({ theme: 'redwood_tree', steps, name: '' }, null)).not.toBeNull();
  });
});

describe.each([3, 4])('a journey of %i books that exists already', (steps) => {
  let store: LocalDataStore;
  let dbName: string;
  let readerId: string;
  const open = async () => {
    dbName = `short-${crypto.randomUUID()}`;
    store = await createLocalStore(dbName);
    await store.getCurrentHousehold();
  };
  const close = async () => {
    await store.close();
    indexedDB.deleteDatabase(dbName);
  };
  beforeEach(async () => {
    await open();
    readerId = (await store.createReader({ household_id: HOUSEHOLD_ID, display_name: 'Test Reader', avatar: '🦊' })).id;
  });
  afterEach(async () => {
    resetCelebrationsForTests();
    await close();
  });

  const start = async (kind: 'built-in' | 'own') =>
    kind === 'built-in'
      ? store.startStandardJourney(readerId, 'redwood_tree', steps, '2026-04-01T00:00:00.000Z')
      : store.startJourney(readerId, customJourneyRef((await store.createCustomJourney({ household_id: HOUSEHOLD_ID, theme: 'redwood_tree', steps, name: 'Short climb' })).id), '2026-04-01T00:00:00.000Z');

  it.each(['built-in', 'own'] as const)('loads, displays, finishes and prints (%s)', async (kind) => {
    const record = await start(kind);
    const status = await loadJourneyStatus(store, readerId);
    expect(status?.journey).toMatchObject({ id: record.journey_id, theme: 'redwood_tree', steps });
    expect(status?.journey.stages.at(-1)?.step).toBe(steps);

    const svg = renderToStaticMarkup(createElement(JourneyPoster, { journey: status!.journey }));
    expect(svg.match(/<circle /g)).toHaveLength(steps);

    for (let i = 0; i < steps; i++) {
      expect(await checkJourneyCompletion(store, readerId)).toBeNull();
      await store.markRead(readerId, `978000000010${i}`, '2026-04-02T00:00:00.000Z');
    }
    expect((await checkJourneyCompletion(store, readerId))?.id).toBe(record.id);
    expect(nextCelebration(await store.listJourneyHistory(readerId), new Set())?.id).toBe(record.id);
  });

  it('restores from a backup', async () => {
    await start('own');
    await start('built-in');
    const backup = JSON.parse(JSON.stringify(await store.exportBackup())) as unknown;
    await close();
    await open();
    await store.importBackup(backup);
    expect((await loadJourneyStatus(store, readerId))?.journey).toMatchObject({ title: getJourney('redwood_tree')!.title, steps });
    const own = (await store.listCustomJourneys(HOUSEHOLD_ID)).find((j) => j.name === 'Short climb');
    expect(await loadJourney(store, customJourneyRef(own!.id))).toMatchObject({ title: 'Short climb', steps });
  });

  it('syncs', () => {
    for (const id of ['7c0e5a52-1b2f-4a8e-9a4b-0d6f2e3c4b5a', standardJourneyId('redwood_tree', steps)]) {
      const op = { id: 'op-1', rec: `custom_journeys:${id}`, f: 'steps', v: steps, t: formatStamp(Date.parse('2026-06-01T00:00:00Z'), 0, 'devA'), dev: 'devA' };
      expect(validate(op).ok).toBe(true);
      expect(recordToRow('custom_journeys', id, { theme: 'redwood_tree', steps, created_at: '2026-01-01T00:00:00.000Z', del: false })).toMatchObject({ steps });
    }
  });
});
