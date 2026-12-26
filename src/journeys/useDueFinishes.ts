import { useCallback } from 'react';
import { useDataQuery, type DataStore, type ReaderJourney } from '../data';
import { dueCelebrations, useCelebrationList } from './celebration';

const NONE: readonly ReaderJourney[] = [];

/** The reader's finished journeys this device hasn't celebrated, oldest first (none until they've been read). */
export function useDueFinishes(readerId: string | null): readonly ReaderJourney[] {
  const { celebrated } = useCelebrationList();
  const query = useCallback((s: DataStore) => (readerId ? s.listJourneyHistory(readerId) : Promise.resolve([])), [readerId]);
  const { data: history } = useDataQuery(query, ['reader_journeys']);
  return celebrated && history ? dueCelebrations(history, celebrated) : NONE;
}
