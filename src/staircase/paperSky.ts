import squirrel from '../screens/journeys/paper/redwood/squirrel@1.5x.webp?no-inline';
import balloon from '../screens/journeys/paper/balloon/balloon-blue@2x.webp?no-inline';
import birds from '../screens/journeys/paper/balloon/birds@2x.webp?no-inline';
import sun from '../screens/journeys/paper/balloon/sun@1x.webp?no-inline';
import { cloudBaseY } from './clouds';
import { altitudeAt, skyT } from './scenery';

/**
 * The paper pieces behind the Bookstack's pile, from the journeys' own pictures: a sun high on the right, birds and
 * a hot-air balloon among the clouds, behind the books, and a squirrel reading on the newest one. CanvasStack.tsx
 * draws them, only with the clouds on. A picture that can't load isn't drawn.
 */
const SOURCES = { sun, birds, balloon, squirrel };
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
const SUN = 120;
const BIRDS = 70;
const BALLOON = 60;
const SQUIRREL = 84;
/** The sun's foot, down the screen: under the title and filters on a phone. */
const SUN_FOOT = 0.41;
/** How far up they are (books above the horizon), and how much of the pile's scroll they move. */
const BIRDS_ALT = 32;
const BALLOON_ALT = 16;
const PARALLAX = 0.3;
/** The sun fades from this sky t on, to none at t 1 (space). Before that it's whole: faded paper looks grey. */
const SUN_FADES = 0.8;
/** The squirrel's place on its book: this share of the book's width on screen left of its middle. */
const SQUIRREL_LEFT = 0.2;

export interface PlacedPiece {
  piece: SkyPiece;
  /** Its middle, and its foot (px). */
  x: number;
  foot: number;
  width: number;
  alpha: number;
}

/** Where the pieces of sky in view go. */
export function placeSkyArt({ width, height, horizon, still }: { width: number; height: number; horizon: number; still: boolean }): PlacedPiece[] {
  const list: PlacedPiece[] = [];
  const sunAlpha = Math.min(1, Math.max(0, (1 - skyT(altitudeAt(height / 2, horizon))) / (1 - SUN_FADES)));
  if (sunAlpha > 0) list.push({ piece: 'sun', x: width - SUN * 0.37, foot: height * SUN_FOOT, width: SUN, alpha: sunAlpha });
  // Moving as the clouds do; with reduced motion it keeps its place in the world.
  const float = (piece: SkyPiece, altitude: number, x: number, wide: number) => {
    const foot = cloudBaseY(altitude, still ? 1 : PARALLAX, horizon, height);
    if (foot > 0 && foot < height + wide * 1.5) list.push({ piece, x, foot, width: wide, alpha: 1 });
  };
  float('birds', BIRDS_ALT, width * 0.14, BIRDS);
  float('balloon', BALLOON_ALT, width * 0.88, BALLOON);
  return list;
}

/** A book's face as it is on screen (stackProjection.ProjectedFace, what's needed of it). */
interface Face {
  side: string;
  origin: { x: number; y: number };
  u: { x: number; y: number };
  v: { x: number; y: number };
}

/** The squirrel on a book: its feet in the middle of the top, or at the top edge of one seen from below. Null when neither shows. */
export function placeSquirrel(faces: readonly Face[]): Pick<PlacedPiece, 'x' | 'foot' | 'width'> | null {
  const face = faces.find((f) => f.side === 'top') ?? faces.find((f) => f.side === 'front');
  if (!face) return null;
  const { origin: o, u, v } = face;
  const xs = [o.x, o.x + u.x, o.x + v.x, o.x + u.x + v.x];
  const across = Math.max(...xs) - Math.min(...xs);
  const middle = o.y + (u.y + v.y) / 2;
  const foot = face.side === 'top' ? middle : middle - Math.abs(v.y) / 2;
  return { x: o.x + (u.x + v.x) / 2 - across * SQUIRREL_LEFT, foot, width: SQUIRREL };
}
