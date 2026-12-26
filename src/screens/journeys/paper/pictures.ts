import { useEffect, useState } from 'react';
import type { Tier } from '../../../journeys/paperScene';
import list from './redwood/pictures.json';
import shared from './shared/pictures.json';

/**
 * The paper Redwood's pictures (baked by `npm run bake-journeys`; docs/journeys.md, "Paper art"):
 * their addresses at this screen's scale, loading them, and keeping them for offline use. They're
 * drawn as CSS backgrounds, so one that's missing leaves what's under it and never a broken picture.
 */

type RedwoodName = keyof typeof list;
/** What every paper journey's finish uses ("Well Done" in stars). */
export type SharedName = keyof typeof shared;
export type PictureName = RedwoodName | SharedName;
export type Scale = '1.5' | '2';

const urls = import.meta.glob<string>('./{redwood,shared}/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

/** The scale to load, by the screen's own pixel ratio: 2 when it's over 1.6 (iPhone, iPad, and the G Pad, which reported 2x), else 1.5. */
export const pictureScale = (pixelRatio: number): Scale => (pixelRatio > 1.6 ? '2' : '1.5');

const isShared = (name: PictureName): name is SharedName => name in shared;
const fileOf = (name: PictureName, scale: Scale) => (isShared(name) ? shared[name] : list[name]).files[scale];
export const urlOf = (name: PictureName, scale: Scale): string | undefined => urls[`./${isShared(name) ? 'shared' : 'redwood'}/${fileOf(name, scale).file}`];

/** The forest seen zoomed out: the journey screen never loads it, and the developer page only when it's wanted. */
const LAZY: readonly PictureName[] = ['wide-forest'];
/** Redwood's own. */
const names = Object.keys(list) as RedwoodName[];
export const STAR_PICTURES = Object.keys(shared) as SharedName[];
/** Where the words' brightest stars are, as shares of the picture: a few of them twinkle. */
export const TWINKLES = shared['well-done'].spots as readonly (readonly number[])[];

export interface PictureTotals {
  /** To download (bytes), and once decoded (4 bytes a pixel). */
  bytes: number;
  decoded: number;
}

export function pictureTotals(wanted: readonly PictureName[], scale: Scale): PictureTotals {
  const files = wanted.map((name) => fileOf(name, scale));
  return { bytes: files.reduce((n, f) => n + f.bytes, 0), decoded: files.reduce((n, f) => n + f.pixels * 4, 0) };
}

export const pictureNames = (wide: boolean): PictureName[] => names.filter((name) => wide || !LAZY.includes(name));

/** Never in the finish: every step is read. */
const NOT_IN_FINISH: readonly PictureName[] = ['branch-left-pale', 'branch-right-pale', 'step-unread'];
const CLOSE: readonly PictureName[] = ['close-left', 'close-right'];

/** What the finish shows, starting at this level: it goes from the ground to the zoomed-out forest and the stars. */
export const finishPictures = (tier: Tier): PictureName[] =>
  [...names, ...STAR_PICTURES].filter((name) => !NOT_IN_FINISH.includes(name) && (tier === 'full' || !CLOSE.includes(name)));

/** Where the pictures are kept for offline use: the service worker's own cache (vite.config.ts, the same name). */
export const PICTURE_CACHE = 'journey-pictures';

/**
 * Keeps pictures that loaded. The service worker keeps what it serves, but on a device's first visit
 * the pictures can load before it has taken over: those are put in its cache from here.
 */
async function keep(wanted: readonly string[]): Promise<void> {
  if (!import.meta.env.PROD || typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(PICTURE_CACHE);
    for (const url of wanted) if (!(await cache.match(url))) await cache.add(url);
  } catch {
    // No room, or no storage: they load again next time.
  }
}

/** Decoded pictures stay in memory while a scene shows them. */
async function load(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

export interface Pictures {
  scale: Scale;
  /** Every picture wanted at first has loaded or failed: the scene can show, all at once. */
  settled: boolean;
  /** Every picture wanted now has loaded or failed. */
  arrived: boolean;
  loaded: ReadonlySet<PictureName>;
  missing: number;
  /** `url("…")` for a picture that loaded, else undefined. */
  background: (name: PictureName) => string | undefined;
}

/** Without these there's no tree: a scene that can't have them gives way to the plain track. */
const NEEDED: readonly PictureName[] = ['trunk', 'crown'];
/** All settled, and there's no tree to show. */
export const noTree = (pictures: Pick<Pictures, 'settled' | 'loaded'>): boolean => pictures.settled && NEEDED.some((name) => !pictures.loaded.has(name));

/** All there, and the finish can't be shown: it needs the zoomed-out forest and the words too. */
export const noFinish = (pictures: Pick<Pictures, 'arrived' | 'loaded'>): boolean =>
  pictures.arrived && [...NEEDED, 'wide-forest' as const, 'well-done' as const].some((name) => !pictures.loaded.has(name));

/** These pictures, loading while the scene is on screen (ones added later load then). */
export function usePictures(wanted: readonly PictureName[]): Pictures {
  const [scale] = useState(() => pictureScale(typeof window === 'undefined' ? 1 : window.devicePixelRatio));
  const [results, setResults] = useState<ReadonlyMap<PictureName, HTMLImageElement | null>>(new Map());
  const key = wanted.join(' ');
  useEffect(() => {
    if (!key) return;
    let gone = false;
    void Promise.all((key.split(' ') as PictureName[]).map(async (name) => [name, await load(urlOf(name, scale))] as const)).then((done) => {
      if (gone) return;
      setResults((before) => new Map([...before, ...done]));
      void keep(done.flatMap(([name, image]) => (image ? [urlOf(name, scale)!] : [])));
    });
    return () => {
      gone = true;
    };
  }, [key, scale]);
  const loaded = new Set([...results].filter(([, image]) => image).map(([name]) => name));
  return {
    scale,
    settled: wanted.length > 0 && wanted.every((name) => LAZY.includes(name) || results.has(name)),
    arrived: wanted.length > 0 && wanted.every((name) => results.has(name)),
    loaded,
    missing: results.size - loaded.size,
    background: (name) => (loaded.has(name) ? `url("${urlOf(name, scale)}")` : undefined),
  };
}
