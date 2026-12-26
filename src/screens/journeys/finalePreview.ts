import { useSyncExternalStore } from 'react';
import type { ResolvedJourney } from '../../journeys/resolve';

/**
 * Developer tools → "Play finale" (1.27.0): a pretend finished journey for CelebrationHost to
 * play over the developer tools, in memory only. Nothing is read or written, and its "Next" only
 * ends the preview: nothing is marked celebrated. (The developer tools hand the journey over here,
 * rather than drawing the celebration themselves, so the startup bundle stays as it is.)
 */

export interface FinalePreview {
  journey: ResolvedJourney;
  /** As the first time on a device (a paper finish can't be skipped then), or again. */
  first: boolean;
  /** A new number each time, so playing the same journey again starts it afresh. */
  run: number;
}

let current: FinalePreview | null = null;
let runs = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function playFinalePreview(journey: ResolvedJourney, first: boolean): void {
  runs += 1;
  current = { journey, first, run: runs };
  notify();
}

export function endFinalePreview(): void {
  current = null;
  notify();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useFinalePreview(): FinalePreview | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
