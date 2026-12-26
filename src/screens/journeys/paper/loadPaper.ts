import type { JourneyId } from '../../../journeys/journeys';
import type { PaperArt } from './pictures';

/** Each paper journey's scene and its pictures' addresses: a chunk of its own, so no journey loads another's. */
const LOADERS: Partial<Record<JourneyId, () => Promise<{ art: PaperArt }>>> = {
  redwood_tree: () => import('./redwood/art'),
  hot_air_balloon: () => import('./balloon/art'),
  ocean_deep: () => import('./ocean/art'),
  rocket_through_space: () => import('./rocket/art'),
  ladder_to_the_moon: () => import('./ladder/art'),
  ocean_cliff: () => import('./cliff/art'),
  rapunzel_tower: () => import('./tower/art'),
  skyscraper: () => import('./skyscraper/art'),
};
/** The journeys it can load (paperThemes.ts lists the same). */
export const LOADED_THEMES = Object.keys(LOADERS) as JourneyId[];

const loading = new Map<JourneyId, Promise<PaperArt>>();

/** A paper journey's art: the same promise each time, so a component can wait for it (React's `use`). One that failed is tried again. */
export function loadPaper(theme: JourneyId): Promise<PaperArt> {
  const known = loading.get(theme);
  if (known) return known;
  const load = LOADERS[theme];
  const art = load ? load().then((m) => m.art) : Promise.reject(new Error(`No paper art for ${theme}`));
  loading.set(theme, art);
  art.catch(() => window.setTimeout(() => loading.delete(theme)));
  return art;
}
