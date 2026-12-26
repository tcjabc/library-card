import type { CSSProperties } from 'react';
import { layoutOf, skyAt, STEP, type PaperScene } from '../../../journeys/paperScene';

/** Where a scene's pieces go, as styles: shared by the journey screen, the finish and the developer pages. */

/** A scene's own colours, for the styles of whatever holds it. */
export const sceneStyle = ({ colours, dim, above }: PaperScene): CSSProperties =>
  ({
    '--paper-sky': `var(${colours.sky})`,
    '--paper-ground': `var(${colours.ground})`,
    '--paper-track': `var(${colours.track})`,
    '--paper-sheet': `var(${dim ?? '--paper-dim'})`,
    ...(above && { '--paper-above': `var(${above})` }),
  }) as CSSProperties;

/** The tall sky's place when the whole of it is squeezed into the view. */
export const wholeSky = (scene: PaperScene): string => `translate3d(0, 0px, 0) scale(1, ${1 / scene.sky.span})`;
export const skyTransform = (scene: PaperScene, scrollTop: number, steps: number, viewHeight: number): string =>
  `translate3d(0, ${Math.round(skyAt(scene, scrollTop, steps, viewHeight) * 10) / 10}px, 0) scale(1, 1)`;

/** Where a step's row goes: its number in the middle of it. */
export function rowPlace(scene: PaperScene, step: number, steps: number): CSSProperties {
  const { x, y } = layoutOf(scene, steps).disc(step);
  return { top: y - STEP / 2, left: x, right: -x };
}

/** The steps in the page's own order: the finish end first when the journey goes up. */
export const stepOrder = (scene: PaperScene, steps: number): number[] => Array.from({ length: steps }, (_, i) => (scene.direction === 'up' ? steps - i : i + 1));
