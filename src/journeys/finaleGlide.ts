import type { JourneyDirection } from './journeys';
import { settleOffsets, type SceneConfig, type SceneLayer } from './scene';

/**
 * The journey finale's glide (1.27.0, pure, unit-tested; src/journeys/finale.ts): only the finale's
 * lazy chunk uses it, so the scene maths stays out of the startup bundle.
 */

/** The glide starts this many steps before the finish (or at the start of a shorter journey). */
export const FINALE_APPROACH_STEPS = 3;

/** The step the glide starts from: FINALE_APPROACH_STEPS before the finish, or the start. */
export function finaleFrom(steps: number): number {
  return Math.max(0, Math.floor(steps) - FINALE_APPROACH_STEPS);
}

/**
 * Where each layer starts (px, from where the finish end puts it) and glides back from: the
 * journey screen's settle (settleOffsets) from finaleFrom(steps) to the finish.
 */
export function finaleGlide(steps: number, direction: JourneyDirection, config: SceneConfig): Record<SceneLayer, number> {
  return settleOffsets(finaleFrom(steps), steps, steps, direction, config);
}
