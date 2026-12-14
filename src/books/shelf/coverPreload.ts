import { PRELOAD_AT_ONCE } from './shelfLayout';

/**
 * Fetches covers ahead of the rows on the page (CoverShelf), a few at a time, in the order asked
 * (nearest first), so they are in the browser's memory and the service worker's cover cache by
 * the time their row arrives, and show at once. Each cover is fetched once per page; a new ask
 * replaces the queue (the covers already on their way finish).
 */

const done = new Set<string>();
const inFlight = new Set<string>();
let queue: string[] = [];

function pump(): void {
  while (inFlight.size < PRELOAD_AT_ONCE && queue.length > 0) {
    const url = queue.shift()!;
    if (done.has(url) || inFlight.has(url)) continue;
    inFlight.add(url);
    const img = new Image();
    // As the shelf's <img> asks for it (no referrer), so it's the same request.
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    const finish = () => {
      inFlight.delete(url);
      done.add(url);
      pump();
    };
    img.onload = finish;
    img.onerror = finish;
    img.src = url;
  }
}

/** Fetch these covers ahead, in this order (photos taken in the app, blob: URLs, are local already). */
export function preloadCovers(urls: readonly string[]): void {
  queue = urls.filter((url) => !done.has(url) && !inFlight.has(url) && /^https?:\/\//i.test(url));
  pump();
}

