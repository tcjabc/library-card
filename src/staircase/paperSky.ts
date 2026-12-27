import squirrel from '../screens/journeys/paper/redwood/squirrel@1.5x.webp?no-inline';
import balloon from '../screens/journeys/paper/balloon/balloon@1.5x.webp?no-inline';
import sun from '../screens/journeys/paper/balloon/sun@1x.webp?no-inline';
import { cloudBaseY } from './clouds';
import { altitudeAt, skyT } from './scenery';

/**
 * The paper pieces behind the Bookstack's pile, from the journeys' own pictures: a sun high on the right, a
 * hot-air balloon among the clouds and a squirrel on the grass. CanvasStack.tsx draws them, always behind
 * the books, and only with the clouds on. A picture that can't load isn't drawn.
 */
const SOURCES = { sun, balloon, squirrel };
export type SkyPiece = keyof typeof SOURCES;
export type SkyArt = Partial<Record<SkyPiece, HTMLImageElement>>;

/** Loads them; `arrived` is called for each, unless stopped first. */
export function loadSkyArt(arrived: (piece: SkyPiece, image: HTMLImageElement) => void): () => void {
  let gone = false;
  for (const piece of Object.keys(SOURCES) as SkyPiece[]) {
    const image = new Image();
    image.src = SOURCES[piece];
    image.decode().then(
      () => {
        if (!gone) arrived(piece, image);
      },
      () => {},
    );
  }
  return () => {
    gone = true;
  };
}

/** Their widths (px). */
const SUN = 150;
const BALLOON = 92;
const SQUIRREL = 84;
/** How far up the balloon is (books above the horizon), and how much of the pile's scroll it moves. */
const BALLOON_ALT = 34;
const BALLOON_PARALLAX = 0.3;
/** The sun fades from this sky t on, to none at t 1 (space). Before that it's whole: faded paper looks grey. */
const SUN_FADES = 0.8;
/** The squirrel sits this far left of the pile's middle, or as far as a narrow screen lets it. */
const SQUIRREL_LEFT = 200;

export interface PlacedPiece {
  piece: SkyPiece;
  /** Its middle, and its foot (px). */
  x: number;
  foot: number;
  width: number;
  alpha: number;
}

/** Where the pieces in view go. `meadow`: the grass's depth below the horizon (px). */
export function placeSkyArt({ width, height, horizon, meadow, ground, still }: { width: number; height: number; horizon: number; meadow: number; ground: boolean; still: boolean }): PlacedPiece[] {
  const list: PlacedPiece[] = [];
  const sunAlpha = Math.min(1, Math.max(0, (1 - skyT(altitudeAt(height / 2, horizon))) / (1 - SUN_FADES)));
  if (sunAlpha > 0) list.push({ piece: 'sun', x: width - SUN * 0.55, foot: Math.min(height * 0.12, 90) + SUN, width: SUN, alpha: sunAlpha });
  // Moving as the clouds do; with reduced motion it keeps its place in the world.
  const foot = cloudBaseY(BALLOON_ALT, still ? 1 : BALLOON_PARALLAX, horizon, height);
  if (foot > 0 && foot < height + BALLOON * 1.5) list.push({ piece: 'balloon', x: Math.max(BALLOON * 0.45, width * 0.16), foot, width: BALLOON, alpha: 1 });
  const grass = horizon + meadow * 0.35;
  if (ground && grass - SQUIRREL < height) list.push({ piece: 'squirrel', x: Math.max(SQUIRREL / 2, width / 2 - SQUIRREL_LEFT), foot: grass, width: SQUIRREL, alpha: 1 });
  return list;
}
