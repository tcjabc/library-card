import { useLayoutEffect, type RefObject } from 'react';
import { topColour } from '../../../journeys/barColour';

/**
 * While a paper finish plays, the phone's status bar takes the colour at the top of the picture
 * (docs/journeys.md, "The finish"). iOS 26 and later ignore theme-color and take the background of
 * the fixed box at the top of the screen, however well it's covered: that's the box the finish is in
 * (the celebration's dialog, or #/dev/redwood). Older iOS and Android read theme-color. Both go back afterwards.
 */
export function useBarColour(root: RefObject<HTMLElement | null>, dusk: boolean): void {
  useLayoutEffect(() => {
    const el = root.current;
    const box = el?.closest<HTMLElement>('dialog, .paper-page');
    const dim = el?.querySelector('.paper-dim');
    const night = el?.querySelector('.paper-finish__dusk');
    if (!el || !box || !dim || !night) return;
    const colour = (piece: Element) => getComputedStyle(piece).backgroundColor;
    const top = topColour(colour(el), dusk ? [colour(night), colour(dim)] : [colour(dim)]);
    if (!top) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = { box: box.style.backgroundColor, meta: meta?.content };
    box.style.backgroundColor = top;
    if (meta) meta.content = top;
    return () => {
      box.style.backgroundColor = before.box;
      if (meta && before.meta !== undefined) meta.content = before.meta;
    };
  });
}
