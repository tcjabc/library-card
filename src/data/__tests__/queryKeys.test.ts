import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkJourneyCompletion } from '../../journeys/completion';
import { loadLibrary } from '../../screens/library/libraryData';
import { loadShelf } from '../../screens/shelfData';
import { createLocalStore } from '../adapters/local';
import { HOUSEHOLD_ID } from '../DataStore';

// 1.50.3: finishing a journey from a book's view opened the view again on top of the celebration.
// The shelf's query was keyed on the reader record, which changes as the journey completes: a new
// key means no data until the query has run again, so the view closed and opened once more.

/** Records a query must not be keyed on (their ids are fine). */
const RECORDS = ['reader', 'household', 'loan', 'book', 'item', 'collection', 'note', 'journey'];

/** Every useCallback that reads the DataStore, with its dependencies. */
function queries(text: string): { deps: string[]; code: string }[] {
  return [...text.matchAll(/useCallback\(\s*(?:async )?\(s(?:: DataStore)?\) =>[\s\S]*?, \[([^\]]*)\],?\s*\)/g)].map((m) => ({
    deps: m[1].split(',').map((d) => d.trim()).filter(Boolean),
    code: m[0],
  }));
}

describe('data queries are keyed on ids, never on a record', () => {
  it('in every screen', () => {
    const src = join(process.cwd(), 'src');
    let seen = 0;
    const offenders: string[] = [];
    for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(f) || f.includes('__tests__')) continue;
      for (const { deps, code } of queries(readFileSync(join(src, f), 'utf8'))) {
        seen += 1;
        if (deps.some((d) => RECORDS.includes(d))) offenders.push(`${f}: ${code}`);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(offenders).toEqual([]);
  });

  it('the check catches a query keyed on the reader record', () => {
    expect(queries('useCallback((s: DataStore) => loadShelf(s, reader), [reader])')[0].deps).toEqual(['reader']);
  });

  it('because the reader record changes as a journey completes, while the shelf and the loans load the same by id', async () => {
    const store = await createLocalStore(`query-keys-${crypto.randomUUID()}`);
    await store.getCurrentHousehold();
    const reader = await store.createReader({ household_id: HOUSEHOLD_ID, display_name: 'Ada', avatar: '🦊' });
    await store.putBook({ isbn: '9780000000002', title: 'Test Book', authors: [], cover_url: null, source: 'manual' });
    const item = await store.addHomeItem(HOUSEHOLD_ID, '9780000000002');
    await store.startJourney(reader.id, 'ocean_deep', '2026-06-01T00:00:00.000Z');
    const before = await store.getReader(reader.id);
    for (let i = 1; i <= 5; i++) await store.markRead(reader.id, '9780000000002', `2026-06-0${i}T01:00:00.000Z`);
    const changed: string[] = [];
    const stop = store.subscribe((change) => changed.push(...change.tables));
    expect(await checkJourneyCompletion(store, reader.id)).not.toBeNull();
    stop();
    expect(changed).toContain('readers');
    expect(await store.getReader(reader.id)).not.toEqual(before);
    const shelf = await loadShelf(store, reader.household_id, reader.id);
    expect(shelf.entries.map((e) => [e.item.id, e.summary?.count])).toEqual([[item.id, 5]]);
    expect((await loadLibrary(store, reader.household_id, reader.id)).readCounts.get('9780000000002')).toBe(5);
    await store.close();
  });
});
