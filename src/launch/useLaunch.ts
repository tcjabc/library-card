import { useCallback, useEffect, useState } from 'react';
import { useStackDecor } from '../staircase/decorSetting';
import { useReducedMotion } from '../ui/useReducedMotion';
import { markLaunchShown, pageLaunchMode } from './launchPage';
import { LAUNCH_SAFETY_MS, launchStep, type LaunchMode, type LaunchPhase, type LaunchZoom } from './launchRule';
import { swallowNextClick } from './launchSkip';

/** What the shelf shows now: playing in a mode, or the finished shelf. */
export type LaunchShown = Exclude<LaunchMode, 'still'> | 'done';

export interface LaunchState {
  shown: LaunchShown;
  /** Whether the shelf may zoom out (Full, Sky decoration still Full): LaunchShelf measures and decides. */
  zoomAllowed: boolean;
  /** Whether it is zooming now: the splash hides its content until it fades in (`splash--launch-zoom`). */
  zoomed: boolean;
  /** LaunchShelf reports its zoom (or null: none) before the first paint. */
  onZoom: (zoom: LaunchZoom | null) => void;
  /** LaunchShelf reports that its animations have all finished: the intro is over. */
  onEnd: () => void;
}

/**
 * The launch intro's state for the splash (docs/launch.md), held by ReaderPicker so both the shelf
 * and the splash's content follow it (1.28.0). Decided once per page (launchPage.ts). While it
 * plays: done when the shelf's animations have finished, or at once on any tap (swallowed: it never
 * presses what's underneath) or key. Reduced motion or Sky decoration None turned on while it plays:
 * finished at once; Sky decoration Reduced: no zoom.
 */
export function useLaunch(): LaunchState {
  const decor = useStackDecor();
  const reduced = useReducedMotion();
  const [mode] = useState(() => pageLaunchMode(decor, reduced));
  const [phase, setPhase] = useState<LaunchPhase>(() => launchStep('idle', { type: 'start', mode }));
  const [zoom, setZoom] = useState<LaunchZoom | null>(null);
  const playing = phase === 'playing';

  // On screen: later visits show it finished, and a play sets the session flag (launchPage.ts).
  useEffect(() => {
    markLaunchShown(mode !== 'still');
  }, [mode]);

  useEffect(() => {
    if (!playing) return;
    const skip = () => setPhase((p) => launchStep(p, { type: 'skip' }));
    const onPointer = () => {
      swallowNextClick(window);
      skip();
    };
    // The intro ends when the shelf's animations have finished (LaunchShelf, onEnd): on a slow cold
    // start they only start with the first frame the browser commits, which can come several hundred
    // ms after this effect, and a timer from here would cut the zoom and the content's fade short.
    // This timer is only a safety net (animations that never report back), from the first frame.
    let end = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      end = window.setTimeout(() => setPhase((p) => launchStep(p, { type: 'end' })), LAUNCH_SAFETY_MS);
    });
    const options = { capture: true, passive: true } as const;
    window.addEventListener('pointerdown', onPointer, options);
    window.addEventListener('keydown', skip, options);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.clearTimeout(end);
      window.removeEventListener('pointerdown', onPointer, options);
      window.removeEventListener('keydown', skip, options);
    };
  }, [playing]);

  const shown: LaunchShown = playing && !reduced && decor !== 'none' && mode !== 'still' ? mode : 'done';
  const zoomAllowed = shown === 'full' && decor === 'full';
  const onEnd = useCallback(() => setPhase((p) => launchStep(p, { type: 'end' })), []);
  return { shown, zoomAllowed, zoomed: zoomAllowed && zoom !== null, onZoom: setZoom, onEnd };
}
