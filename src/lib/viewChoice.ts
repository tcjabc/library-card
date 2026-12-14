import { useState } from 'react';

/**
 * A screen's view choice (Grid / List on the grown-up screens; Covers / List on My Bookshelf and
 * Library Books, src/books/bookView.ts), remembered on this device (localStorage; keys start with
 * library-card: so "Reset this device" clears them). Only a choice that differs from the screen's
 * default is stored; the default when unset, unknown or when storage is unavailable.
 */

export type ViewChoice = 'grid' | 'list';

/** A stored value as one of a screen's views, or null when it isn't one (then the default shows). */
export type ParseView<V extends string> = (stored: string) => V | null;

const parseGridList: ParseView<ViewChoice> = (stored) => (stored === 'grid' || stored === 'list' ? stored : null);

export function readStoredView<V extends string>(key: string, fallback: V, parse: ParseView<V>): V {
  try {
    const stored = window.localStorage.getItem(key);
    return (stored === null ? null : parse(stored)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredView<V extends string>(key: string, view: V, fallback: V): void {
  try {
    if (view === fallback) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, view);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}

/** The choice for `key` (read again when the key changes, e.g. another reader) and a setter that remembers it. */
export function useStoredView<V extends string>(key: string, fallback: V, parse: ParseView<V>): [V, (view: V) => void] {
  const [state, setState] = useState(() => ({ key, view: readStoredView(key, fallback, parse) }));
  const view = state.key === key ? state.view : readStoredView(key, fallback, parse);
  const choose = (next: V) => {
    setState({ key, view: next });
    writeStoredView(key, next, fallback);
  };
  return [view, choose];
}

export const readViewChoice = (key: string, fallback: ViewChoice): ViewChoice => readStoredView(key, fallback, parseGridList);

export const writeViewChoice = (key: string, view: ViewChoice, fallback: ViewChoice): void => writeStoredView(key, view, fallback);

/** Grid / List (the grown-up screens). */
export const useViewChoice = (key: string, fallback: ViewChoice) => useStoredView(key, fallback, parseGridList);
