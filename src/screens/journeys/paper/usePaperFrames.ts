import { useEffect, useRef, type RefObject } from 'react';
import { countFrame, NO_FRAMES, type Tier } from '../../../journeys/paperScene';
import { FRAME_BREAK_MS } from '../../../journeys/sceneBudget';
import { browserFrameHost, frameSampler } from '../sceneFrames';

/** How long frames are measured after a scroll event, and after the scene opens (ms). */
const SCROLL_SAMPLE_MS = 250;
const OPEN_SAMPLE_MS = 3000;
/** Not counted: the pictures' first drawing, just after they arrive (ms). */
const OPEN_SETTLE_MS = 600;

/** What the scene follows: the developer page's scrolling box, or the page itself (PaperJourney.tsx). */
export interface Scroller {
  /** How far down the tree the view's top is (px). */
  readonly scrollTop: number;
  addEventListener(type: 'scroll', listener: () => void, options?: AddEventListenerOptions): void;
  removeEventListener(type: 'scroll', listener: () => void): void;
}

interface FramesProps {
  scroller: RefObject<Scroller | null>;
  tier: Tier;
  /** The pictures have arrived: until then a slow frame is loading, not drawing. */
  settled: boolean;
  /** The developer page measures at every level; a journey screen only while a slower level is left. */
  always?: boolean;
  pretendSlow?: boolean;
  /** About a second of frames, averaged (ms). */
  onFrames: (average: number, slow: boolean) => void;
}

/** Counts frames while anything moves: just after the scene opens, and while the page scrolls. */
export function usePaperFrames({ scroller, tier, settled, always = false, pretendSlow = false, onFrames }: FramesProps): void {
  const heard = useRef(onFrames);
  useEffect(() => {
    heard.current = onFrames;
  }, [onFrames]);
  const ambient = tier === 'full' || tier === 'no-close';
  useEffect(() => {
    const box = scroller.current;
    if (!box || !settled || (tier === 'still' && !always)) return;
    let count = NO_FRAMES;
    const sampler = frameSampler(browserFrameHost(), (dt) => {
      if (dt > FRAME_BREAK_MS) return;
      const next = countFrame(count, dt, pretendSlow);
      count = next.count;
      if (next.average !== undefined) heard.current(next.average, next.slow === true);
    });
    const scrolled = () => sampler.keepAlive(SCROLL_SAMPLE_MS);
    const begin = window.setTimeout(() => {
      if (ambient || always) sampler.keepAlive(OPEN_SAMPLE_MS);
      box.addEventListener('scroll', scrolled, { passive: true });
    }, OPEN_SETTLE_MS);
    return () => {
      window.clearTimeout(begin);
      box.removeEventListener('scroll', scrolled);
      sampler.stop();
    };
  }, [scroller, tier, ambient, always, pretendSlow, settled]);
}
