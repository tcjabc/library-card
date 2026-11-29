import { HOUSEHOLD_ID } from '../data';
import { getJourney, type JourneyId } from '../journeys/journeys';
import { customJourneyDefinition, type ResolvedJourney } from '../journeys/resolve';

/** A finished journey to play: the built-in at its own length, otherwise a pretend custom one (never stored). */
export function finalePreviewJourney(theme: JourneyId, steps: number): ResolvedJourney | undefined {
  const builtIn = getJourney(theme);
  if (!builtIn) return undefined;
  if (steps === builtIn.steps) return builtIn;
  return customJourneyDefinition({
    id: 'dev-finale',
    household_id: HOUSEHOLD_ID,
    theme,
    steps,
    name: null,
    created_at: new Date(0).toISOString(),
    archived_at: null,
  });
}
