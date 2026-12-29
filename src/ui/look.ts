import { useLayoutEffect } from 'react';
import type { Reader } from '../data';
import { isGrownUpPath } from '../grownups/session';

/**
 * Which look the whole page wears: "plain" for grown-ups (white, thin lines, book titles in a book
 * face), or the children's. It is an attribute on <html>, so sheets, toasts and anything else outside
 * the screen's own element wear it too; the tokens for it are in theme.css (`[data-look='plain']`).
 */
export type Look = 'plain' | 'kids';

/** Grown-ups' pages and the developer tools are plain whoever opened them; so is a grown-up's own reading. The sign-in screen and its card scanner aren't. */
export function lookFor(path: string, reader: Pick<Reader, 'kind'> | null): Look {
  if (isGrownUpPath(path)) return 'plain';
  // The family Bookstack is the children's, whoever looks.
  return path !== '/' && path !== '/scan' && path !== '/staircase' && reader?.kind === 'grown_up' ? 'plain' : 'kids';
}

/** Puts the look on the page, and the page's own colour behind the status bar for grown-ups (less colour round a white page). */
export function useLook(look: Look): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.look = look;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta || look !== 'plain') return;
    const before = meta.content;
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)');
    const paint = () => {
      meta.content = getComputedStyle(root).getPropertyValue('--color-bg').trim() || before;
    };
    paint();
    dark?.addEventListener('change', paint);
    return () => {
      dark?.removeEventListener('change', paint);
      meta.content = before;
    };
  }, [look]);
}
