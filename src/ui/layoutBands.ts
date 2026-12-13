import { useSyncExternalStore } from 'react';

/**
 * The shared layout bands (docs/layout.md). CSS can't import these, so stylesheets write the same
 * strings out in full; `src/__tests__/layoutBands.test.ts` fails if any `orientation: landscape`
 * media query in src/ is not exactly one of them. Min/max form only (no range syntax): Chrome 103
 * ignores `height <= 50rem`.
 */

/** A short screen on its side: a tablet (the G Pad's 1280×620 Chrome view, an iPad) or a phone. */
export const LANDSCAPE_BAND = '(orientation: landscape) and (max-height: 50rem)';

/** A phone on its side: the shortest landscape screens, inside LANDSCAPE_BAND. */
export const PHONE_LANDSCAPE_BAND = '(orientation: landscape) and (max-height: 30rem)';

export const LAYOUT_BANDS = [LANDSCAPE_BAND, PHONE_LANDSCAPE_BAND] as const;

/** Whether `query` matches now: false where the browser can't say. */
export function mediaMatches(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

function subscriber(query: string) {
  return (onChange: () => void): (() => void) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
    const media = window.matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  };
}

const subscribers = new Map<string, (onChange: () => void) => () => void>();

/** A media query, followed live (a turn of the device, a resized window). */
export function useMediaQuery(query: string): boolean {
  let subscribe = subscribers.get(query);
  if (!subscribe) {
    subscribe = subscriber(query);
    subscribers.set(query, subscribe);
  }
  return useSyncExternalStore(subscribe, () => mediaMatches(query), () => false);
}
