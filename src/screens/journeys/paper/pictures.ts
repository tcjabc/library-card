import { useEffect, useState } from 'react';
import { isClose, layoutOf, type PaperScene, type Tier } from '../../../journeys/paperScene';
import shared from './shared/pictures.json';

/**
 * The paper journeys' pictures (baked by `npm run bake-journeys`; docs/journeys.md, "Paper art"):
 * their addresses at this screen's scale, loading them, and keeping them for offline use. They're
 * drawn as CSS backgrounds, so one that's missing leaves what's under it and never a broken picture.
 * Each journey's own are in its folder, with its scene (loadPaper.ts); what they all use is in `shared`.
 */

export type Scale = '1.5' | '2';
export interface PictureInfo {
  width: number;
  height: number;
  files: Record<Scale, { file: string; bytes: number; pixels: number }>;
}
/** Pictures, and their files' addresses by "./name@2x.webp". */
export interface PictureSet {
  list: Readonly<Record<string, PictureInfo>>;
  urls: Readonly<Record<string, string>>;
}
export interface PaperArt extends PictureSet {
  scene: PaperScene;
}

const SHARED: Readonly<Record<string, PictureInfo>> = shared;
const sharedUrls = import.meta.glob<string>('./shared/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

/** The scale to load, by the screen's own pixel ratio: 2 when it's over 1.6 (iPhone, iPad, and the G Pad, which reported 2x), else 1.5. */
export const pictureScale = (pixelRatio: number): Scale => (pixelRatio > 1.6 ? '2' : '1.5');

/** A picture's size and files: its journey's own, or the shared one. */
export function pictureOf(art: PictureSet, name: string): PictureInfo {
  const info = art.list[name] ?? SHARED[name];
  if (!info) throw new Error(`No picture called ${name}`);
  return info;
}
export function urlOf(art: PictureSet, name: string, scale: Scale): string | undefined {
  const { file } = pictureOf(art, name).files[scale];
  return name in art.list ? art.urls[`./${file}`] : sharedUrls[`./shared/${file}`];
}

/** What only the finish's star screen uses. */
export const STAR_PICTURES: readonly string[] = ['well-done', 'twinkle', 'sky-stars'];
/** Where the words' brightest stars are, as shares of the picture: a few of them twinkle. */
export const TWINKLES = shared['well-done'].spots as readonly (readonly number[])[];

export interface PictureTotals {
  /** To download (bytes), and once decoded (4 bytes a pixel). */
  bytes: number;
  decoded: number;
}

export function pictureTotals(art: PictureSet, wanted: readonly string[], scale: Scale): PictureTotals {
  const files = wanted.map((name) => pictureOf(art, name).files[scale]);
  return { bytes: files.reduce((n, f) => n + f.bytes, 0), decoded: files.reduce((n, f) => n + f.pixels * 4, 0) };
}

/** A journey's own: the journey screen never loads those only the zoomed-out view and the finish show. */
export const pictureNames = (art: PaperArt, wide: boolean): string[] => Object.keys(art.list).filter((name) => wide || !art.scene.later.includes(name));

const closeOnes = (scene: PaperScene) => new Set(scene.passers(layoutOf(scene, 30)).filter(isClose).map((p) => p.pic));

/** What the finish shows, starting at this level: from the start of the journey to the zoomed-out view and the stars. */
export function finishPictures(art: PaperArt, tier: Tier): string[] {
  const close = closeOnes(art.scene);
  return [...pictureNames(art, true), ...STAR_PICTURES].filter((name) => !art.scene.unfinished.includes(name) && (tier === 'full' || !close.has(name)));
}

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
  loaded: ReadonlySet<string>;
  missing: number;
  /** `url("…")` for a picture that loaded, else undefined. */
  background: (name: string) => string | undefined;
  /** A picture's own size (px). */
  size: (name: string) => { width: number; height: number };
}

/** All settled, and there's no track to show: the scene gives way to the plain one. */
export const noTrack = (art: PaperArt, pictures: Pick<Pictures, 'settled' | 'loaded'>): boolean => pictures.settled && art.scene.needed.some((name) => !pictures.loaded.has(name));

/** All there, and the finish can't be shown: it needs the zoomed-out view and the words too. */
export const noFinish = (art: PaperArt, pictures: Pick<Pictures, 'arrived' | 'loaded'>): boolean =>
  pictures.arrived && [...art.scene.needed, ...art.scene.wide.slice(0, 1).map((w) => w.pic), 'well-done'].some((name) => !pictures.loaded.has(name));

/** These pictures, loading while the scene is on screen (ones added later load then). */
export function usePictures(art: PictureSet & { scene?: PaperScene }, wanted: readonly string[]): Pictures {
  const [scale] = useState(() => pictureScale(typeof window === 'undefined' ? 1 : window.devicePixelRatio));
  const [results, setResults] = useState<ReadonlyMap<string, HTMLImageElement | null>>(new Map());
  const key = wanted.join(' ');
  useEffect(() => {
    if (!key) return;
    let gone = false;
    void Promise.all(key.split(' ').map(async (name) => [name, await load(urlOf(art, name, scale))] as const)).then((done) => {
      if (gone) return;
      setResults((before) => new Map([...before, ...done]));
      void keep(done.flatMap(([name, image]) => (image ? [urlOf(art, name, scale)!] : [])));
    });
    return () => {
      gone = true;
    };
  }, [art, key, scale]);
  const loaded = new Set([...results].filter(([, image]) => image).map(([name]) => name));
  return {
    scale,
    settled: wanted.length > 0 && wanted.every((name) => art.scene?.later.includes(name) || results.has(name)),
    arrived: wanted.length > 0 && wanted.every((name) => results.has(name)),
    loaded,
    missing: results.size - loaded.size,
    background: (name) => (loaded.has(name) ? `url("${urlOf(art, name, scale)}")` : undefined),
    size: (name) => pictureOf(art, name),
  };
}
