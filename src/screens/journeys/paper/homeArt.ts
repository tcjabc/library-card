import type { PictureInfo, PictureSet } from './pictures';
import balloon from './balloon/pictures.json';
import cliff from './cliff/pictures.json';
import ladder from './ladder/pictures.json';
import ocean from './ocean/pictures.json';
import redwood from './redwood/pictures.json';
import rocket from './rocket/pictures.json';
import skyscraper from './skyscraper/pictures.json';
import tower from './tower/pictures.json';

/** Every journey's pictures by "folder/name", for a home, which uses a few from more than one. Addresses only: nothing loads until it's asked for. */
const FOLDERS: Record<string, Record<string, PictureInfo>> = { balloon, cliff, ladder, ocean, redwood, rocket, skyscraper, tower };

const list = Object.fromEntries(
  Object.entries(FOLDERS).flatMap(([folder, pictures]) =>
    Object.entries(pictures).map(([name, { width, height, files }]) => {
      const inFolder = (scale: '1.5' | '2') => ({ ...files[scale], file: `${folder}/${files[scale].file}` });
      return [`${folder}/${name}`, { width, height, files: { '1.5': inFolder('1.5'), '2': inFolder('2') } }];
    }),
  ),
);

export const homeArt: PictureSet = {
  list,
  urls: import.meta.glob<string>(['./*/*.webp', '!./shared/*'], { eager: true, query: '?url&no-inline', import: 'default' }),
};
