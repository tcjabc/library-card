import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { JourneyId } from '../../journeys/journeys';
import type { SceneArtProps } from './scenes/art';

/**
 * Each scene's art (src/screens/journeys/scenes/*), loaded on demand, one chunk per scene: shared
 * by the journey screen (JourneyScene.tsx) and the finale (JourneyFinale.tsx), so both load the
 * same chunk. Looked up by theme, never by journey id.
 * Redwood Tree is drawn in cut paper instead (scene.ts PAPER_THEMES, src/screens/journeys/paper).
 */

export type { SceneArtProps };
export type SceneArt = ComponentType<SceneArtProps>;

export const SCENE_ART: Partial<Record<JourneyId, LazyExoticComponent<SceneArt>>> = {
  hot_air_balloon: lazy(() => import('./scenes/HotAirBalloonScene')),
  ocean_deep: lazy(() => import('./scenes/OceanDeepScene')),
  ocean_cliff: lazy(() => import('./scenes/OceanCliffScene')),
  skyscraper: lazy(() => import('./scenes/SkyscraperScene')),
  rapunzel_tower: lazy(() => import('./scenes/RapunzelTowerScene')),
  ladder_to_the_moon: lazy(() => import('./scenes/LadderToTheMoonScene')),
  rocket_through_space: lazy(() => import('./scenes/RocketThroughSpaceScene')),
};
