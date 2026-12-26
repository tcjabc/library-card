import type { ComponentType, LazyExoticComponent } from 'react';
import type { JourneyId } from '../../journeys/journeys';
import type { SceneArtProps } from './scenes/art';

/**
 * Each scene's art (src/screens/journeys/scenes/*), loaded on demand, one chunk per scene: shared
 * by the journey screen (JourneyScene.tsx) and the finale (JourneyFinale.tsx), so both load the
 * same chunk. Looked up by theme, never by journey id.
 * None has any now: all eight are drawn in cut paper instead (paperThemes.ts PAPER_THEMES, src/screens/journeys/paper).
 */

export type { SceneArtProps };
export type SceneArt = ComponentType<SceneArtProps>;

export const SCENE_ART: Partial<Record<JourneyId, LazyExoticComponent<SceneArt>>> = {};
