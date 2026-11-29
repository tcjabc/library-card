import { HOUSEHOLD_ID, useDataQuery, type CustomJourney, type DataStore } from '../data';

const EMPTY: readonly CustomJourney[] = [];

const query = (s: DataStore) => s.listCustomJourneys(HOUSEHOLD_ID, { includeArchived: true });

/**
 * The household's custom journeys, archived ones too, kept up to date (a change on this device,
 * another tab or another device), or undefined until the first read has answered. A failed read
 * counts as answered (none), so nothing waits on it for ever.
 */
export function useCustomJourneyList(): readonly CustomJourney[] | undefined {
  const { data, error } = useDataQuery(query, ['custom_journeys']);
  return data ?? (error ? EMPTY : undefined);
}

/** useCustomJourneyList, empty until the first read (and on devices with none): for lists that may fill in late. */
export function useCustomJourneys(): readonly CustomJourney[] {
  return useCustomJourneyList() ?? EMPTY;
}
