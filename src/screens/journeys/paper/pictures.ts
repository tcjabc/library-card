import { useEffect, useState } from 'react';
import list from './redwood/pictures.json';

/**
 * The paper Redwood's pictures (baked by `npm run bake-journeys`; docs/journeys.md, "Paper art"):
 * their addresses at this screen's scale, and loading them. They're drawn as CSS backgrounds, so one
 * that's missing leaves what's under it (the sky colour, the plain track) and never a broken picture.
 */

export type PictureName = keyof typeof list;
type Scale = '1.5' | '2';

const urls = import.meta.glob<string>('./redwood/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

/** The scale to load: 2 for the sharpest screens (iPhone, iPad), else 1.5 (the G Pad, a computer). */
export const pictureScale = (pixelRatio: number): Scale => (pixelRatio > 1.6 ? '2' : '1.5');

const fileOf = (name: PictureName, scale: Scale) => list[name].files[scale];
const urlOf = (name: PictureName, scale: Scale) => urls[`./redwood/${fileOf(name, scale).file}`];

/** The forest seen zoomed out loads the first time it's wanted. */
const LAZY: readonly PictureName[] = ['wide-forest'];
const names = Object.keys(list) as PictureName[];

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

/** Loads and decodes one picture; false if it can't be had. */
async function load(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return true;
  } catch {
    return false;
  }
}

export interface Pictures {
  scale: Scale;
  /** Every picture wanted at first has loaded or failed: the scene can show, all at once. */
  settled: boolean;
  loaded: ReadonlySet<PictureName>;
  missing: number;
  /** `url("…")` for a picture that loaded, else undefined. */
  background: (name: PictureName) => string | undefined;
}

/** The scene's pictures, loading while `on` (and the zoomed-out forest once `wide`). */
export function usePictures(on: boolean, wide: boolean): Pictures {
  const [scale] = useState(() => pictureScale(window.devicePixelRatio));
  const [results, setResults] = useState<ReadonlyMap<PictureName, boolean>>(new Map());
  useEffect(() => {
    if (!on) return;
    let gone = false;
    const wanted = wide ? LAZY : pictureNames(false);
    void Promise.all(wanted.map(async (name) => [name, await load(urlOf(name, scale))] as const)).then((done) => {
      if (!gone) setResults((before) => new Map([...before, ...done]));
    });
    return () => {
      gone = true;
    };
  }, [on, wide, scale]);
  const loaded = new Set([...results].filter(([, ok]) => ok).map(([name]) => name));
  return {
    scale,
    settled: pictureNames(false).every((name) => results.has(name)),
    loaded,
    missing: results.size - loaded.size,
    background: (name) => (loaded.has(name) ? `url("${urlOf(name, scale)}")` : undefined),
  };
}
