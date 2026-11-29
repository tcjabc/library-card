import type { CSSProperties } from 'react';
import type { SceneLayer } from '../../../journeys/scene';

/**
 * Scene colours always come from theme tokens (--journey-scene-*, light and dark
 * values in src/theme.css), never from the art: `paint('balloon-sky-low')` is
 * the fill var(--journey-scene-balloon-sky-low).
 */
export const paint = (token: string): CSSProperties => ({ fill: `var(--journey-scene-${token})` });

/** An outline in a token's colour (bubbles, ropes). */
export const ink = (token: string, width: number): CSSProperties => ({ fill: 'none', stroke: `var(--journey-scene-${token})`, strokeWidth: width });

/** Where a piece of art sits in its layer (all in CSS units; top/bottom % are of the layer's height). */
export const at = (place: { left?: string; right?: string; top?: string; bottom?: string; width: string; height?: string }): CSSProperties => place;

/** What every scene's default export takes: the layer to draw, and whether it's drawn for the finale. */
export interface SceneArtProps {
  layer: SceneLayer;
  /**
   * Drawn for the finale (1.27.0): the hook for each theme's flourish elements (1.29.0), which
   * only the finale shows. Nothing uses it yet: the art is the same either way.
   */
  finale?: boolean;
}
