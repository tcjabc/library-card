import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { layoutOf, move, type PaperScene, type Tier } from '../../../journeys/paperScene';
import { anchorsOf, canFollow, pathOf, scrollAtStep, stepAtScroll, type PageRange } from '../../../journeys/savedHops';
import { travelDriver, type TravelDriver, type TravelPage } from '../../../journeys/travelDriver';
import type { TravellerParts } from './PaperScenery';
import type { Scroller } from './usePaperFrames';

/** What the traveller moves over: the page's scroll, which it can also move. */
export interface PageScroller extends Scroller {
  scrollTo(top: number): void;
}

interface Props {
  scene: PaperScene;
  steps: number;
  /** The last step hopped to, when the screen opened. */
  hopped: number;
  progress: number;
  tier: Tier;
  scroller: RefObject<PageScroller>;
  range: PageRange | null;
  /** The view's size: turning the screen puts the traveller's step in the middle again. */
  size: string;
  onLand: (step: number) => void;
}

/**
 * The traveller on a journey screen (docs/journeys.md, "Saved hops"): along its own path with the page,
 * as far as the last hopped step, and one step on for each hop. Its place is written straight to its own
 * transform; React hears only when a hop lands.
 */
export function useTraveller({ scene, steps, hopped, progress, tier, scroller, range, size, onLand }: Props): { parts: TravellerParts; hop: () => void } {
  const body = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  const parts = useMemo(() => ({ body, turn, face }), []);
  const landed = useRef(onLand);
  useEffect(() => {
    landed.current = onLand;
  }, [onLand]);

  const driver = useRef<TravelDriver | null>(null);
  const [first] = useState(hopped);
  useLayoutEffect(() => {
    const layout = layoutOf(scene, steps);
    const spot = pathOf(layout, scene.traveller);
    const start = layout.rest(0);
    let side = 0;
    const made = travelDriver(
      {
        frame: (run) => requestAnimationFrame(run),
        cancelFrame: (id) => cancelAnimationFrame(id),
        later: (run, ms) => window.setTimeout(run, ms),
        cancelLater: (id) => window.clearTimeout(id),
        scrollTop: () => scroller.current.scrollTop,
        scrollTo: (top) => scroller.current.scrollTo(top),
        landed: (step) => landed.current(step),
        place: (at) => {
          const el = body.current;
          if (!el) return;
          const now = spot(at);
          el.style.transform = move(now.x - start.x, now.y - start.y);
          // What it wears changes only as it leaves the start or comes back to it, and its way round at a step.
          const place = at < 0.01 ? 'start' : 'way';
          if (el.dataset.place !== place) el.dataset.place = place;
          if (!scene.traveller.turns || now.side === side) return;
          side = now.side;
          for (const part of [turn.current, face.current]) if (part) part.style.transform = `scaleX(${side})`;
        },
      },
      first,
    );
    driver.current = made;
    const box = scroller.current;
    box.addEventListener('scroll', made.scrolled, { passive: true });
    const taken = (event: Event) => {
      // A finger that slips on the button is still tapping.
      if (!(event.target instanceof Element && event.target.closest('button'))) made.release();
    };
    window.addEventListener('wheel', taken, { passive: true });
    window.addEventListener('touchmove', taken, { passive: true });
    return () => {
      made.stop();
      driver.current = null;
      box.removeEventListener('scroll', made.scrolled);
      window.removeEventListener('wheel', taken);
      window.removeEventListener('touchmove', taken);
    };
  }, [scene, steps, first, scroller]);

  const page = useMemo<TravelPage | null>(() => {
    if (!range) return null;
    const anchors = anchorsOf(layoutOf(scene, steps));
    return { follows: canFollow(range, steps), stepAt: (scroll) => stepAtScroll(range, anchors, scroll), scrollFor: (step) => scrollAtStep(range, anchors, step) };
  }, [scene, steps, range]);
  const still = tier === 'still';
  useLayoutEffect(() => driver.current?.update({ progress, still, page }), [progress, still, page]);

  // Start with the last hopped step in the middle, and keep the traveller's there when the screen is turned.
  const sized = useRef('');
  useLayoutEffect(() => {
    if (!page || !driver.current || sized.current === size) return;
    sized.current = size;
    scroller.current.scrollTo(page.scrollFor(driver.current.step));
  }, [page, size, scroller]);

  const hop = useCallback(() => driver.current?.hop(), []);
  return { parts, hop };
}
