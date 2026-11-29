import { useSyncExternalStore } from 'react';

/** Whether the page is visible now (not a background tab, not a locked screen): true where the browser can't say. */
export function documentVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

function subscribe(onChange: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/** documentVisible, followed live (the journey finale waits for it, 1.27.0). */
export function useDocumentVisible(): boolean {
  return useSyncExternalStore(subscribe, documentVisible, () => true);
}
