import type { JourneyId } from './journeys';

/**
 * The journeys drawn in cut paper (1.54.0; paperScene.ts, src/screens/journeys/paper), each by its short
 * name: its folder there, and its developer page (#/dev/redwood). A journey is looked up by its theme,
 * never its id, so every length gets it: the built-in, the standard ones and the household's own. (On its
 * own, so the startup bundle can ask without the scenes' numbers.)
 */
export const PAPER_NAMES = { redwood: 'redwood_tree', balloon: 'hot_air_balloon', ocean: 'ocean_deep', rocket: 'rocket_through_space', ladder: 'ladder_to_the_moon', cliff: 'ocean_cliff', tower: 'rapunzel_tower', skyscraper: 'skyscraper' } as const satisfies Record<string, JourneyId>;

export const PAPER_THEMES: readonly JourneyId[] = Object.values(PAPER_NAMES);
export const isPaper = (journey: { theme: JourneyId }): boolean => PAPER_THEMES.includes(journey.theme);

/** The journey a developer page shows, by its path. */
export const paperPage = (path: string): JourneyId | undefined => Object.entries(PAPER_NAMES).find(([name]) => path === `/dev/${name}`)?.[1];
