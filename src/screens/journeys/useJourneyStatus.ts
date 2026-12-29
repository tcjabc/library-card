import { useCallback, useEffect } from 'react';
import { useDataQuery, type DataStore, type ReaderJourney } from '../../data';
import { watchJourneyCompletion } from '../../journeys/completion';
import { loadJourney, type ResolvedJourney } from '../../journeys/resolve';
import { isPaper } from '../../journeys/paperThemes';
import { hoppedStep, hopsWaiting } from '../../journeys/savedHops';
import { deviceStorage, readSeenStep, writeSeenStep } from '../../journeys/journeySeen';
import { filledSteps, journeyProgress, type FilledStep } from '../../journeys/progress';

export interface JourneyStatus {
  record: ReaderJourney;
  journey: ResolvedJourney;
  /** Steps climbed, 0..journey.steps. */
  progress: number;
  filled: FilledStep[];
}

export const JOURNEY_TABLES = ['readers', 'reader_journeys', 'read_events', 'custom_journeys'] as const;

/**
 * The reader's active journey and progress, or null when there is none: every confirmed read since
 * the journey started, re-reads included (src/journeys/progress.ts), from one indexed range.
 */
export async function loadJourneyStatus(store: DataStore, readerId: string): Promise<JourneyStatus | null> {
  const record = await store.getActiveJourney(readerId);
  const journey = record ? await loadJourney(store, record.journey_id) : undefined;
  if (!record || !journey) return null;
  const reads = await store.listReadEventsSince(readerId, record.started_at);
  return {
    record,
    journey,
    progress: journeyProgress(reads, record.started_at, journey.steps),
    filled: filledSteps(reads, record.started_at, journey.steps),
  };
}

export function useJourneyStatus(readerId: string) {
  const query = useCallback((s: DataStore) => loadJourneyStatus(s, readerId), [readerId]);
  const { data, loading, store } = useDataQuery(query, JOURNEY_TABLES);
  return { status: data ?? null, loading, store };
}

/**
 * Runs the completion check while a screen is open: when it opens and after
 * every change to reads (a read synced from another device, a grown-up
 * confirming one elsewhere), so a journey finished elsewhere still celebrates
 * and the journey screen never sits at "0 more books to go!".
 */
export function useCompletionCheck(store: DataStore | null, readerId: string): void {
  useEffect(() => (store ? watchJourneyCompletion(store, readerId) : undefined), [store, readerId]);
}

/**
 * The hops waiting on this device for a reader's journey (savedHops.ts), read when the screen shows. An
 * undone read lowers the step hopped to, so the next book is a hop again.
 */
export function useWaitingHops(readerId: string, status: JourneyStatus | null): number {
  const seen = status && isPaper(status.journey) ? readSeenStep(deviceStorage(), readerId, status.record.id) : null;
  const recordId = status?.record.id;
  const progress = status?.progress ?? 0;
  const undone = recordId !== undefined && seen !== null && seen > progress;
  useEffect(() => {
    if (undone) writeSeenStep(deviceStorage(), readerId, recordId, hoppedStep(seen, progress));
  }, [undone, readerId, recordId, seen, progress]);
  return hopsWaiting(seen, progress);
}
