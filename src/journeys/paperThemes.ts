import type { JourneyId } from './journeys';

/**
 * The journeys drawn in cut paper (1.54.0; paperScene.ts, src/screens/journeys/paper), by theme, never
 * id, so every length gets it: the built-in, the standard ones and the household's own. (On its own, so
 * the startup bundle can ask without the scenes' numbers.)
 */
export const PAPER_THEMES: readonly JourneyId[] = ['redwood_tree'];
export const isPaper = (journey: { theme: JourneyId }): boolean => PAPER_THEMES.includes(journey.theme);
