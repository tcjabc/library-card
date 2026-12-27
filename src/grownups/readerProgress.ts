import type { DataStore, DataTable, Reader } from '../data';
import { journeyProgress } from '../journeys/progress';
import { loadJourney } from '../journeys/resolve';
import { readStats } from './helpers';

export const READER_TABLES: DataTable[] = ['readers', 'read_events', 'reader_journeys', 'custom_journeys'];

/** How much each reader has read and how far their journey is (Home and Family). */
export interface ReaderRow {
  reader: Reader;
  booksRead: number;
  rereads: number;
  journey: { emoji: string; title: string; progress: number; steps: number } | null;
  completed: number;
}

export async function loadReaders(store: DataStore, householdId: string): Promise<ReaderRow[]> {
  const readers = await store.listReaders(householdId);
  return Promise.all(
    readers.map(async (reader) => {
      const [summaries, active, completed] = await Promise.all([
        store.listReadSummaries(reader.id),
        store.getActiveJourney(reader.id),
        store.countCompletedJourneys(reader.id),
      ]);
      const def = active ? await loadJourney(store, active.journey_id) : undefined;
      // The stats stay on the summaries; the journey counts every confirmed read since it started.
      const reads = active && def ? await store.listReadEventsSince(reader.id, active.started_at) : [];
      return {
        reader,
        ...readStats(summaries),
        journey:
          active && def
            ? { emoji: def.emoji, title: def.title, steps: def.steps, progress: journeyProgress(reads, active.started_at, def.steps) }
            : null,
        completed: Object.values(completed).reduce((sum, n) => sum + n, 0),
      };
    }),
  );
}
