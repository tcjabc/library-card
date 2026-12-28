import type { JourneyId } from '../../../journeys/journeys';

/**
 * What a child's home shows of each journey (PaperHome.tsx; docs/journeys.md, "Home"). The ground and the
 * places on it never change: a journey brings its sky and one hero. Every picture is one of the journeys'
 * own, named "folder/picture", and only these few are fetched. Numbers are the mock-ups' own, in CSS px
 * on a 390 x 844 phone (`tall`) and a 1280 x 620 tablet (`wide`); screens/hub.css scales them to any other.
 */

/** Left, top and width, and a height when it isn't the picture's own shape. */
export type Spot = readonly [x: number, y: number, w: number, h?: number];

export interface SkyPiece {
  pic: string;
  tall: Spot;
  wide: Spot;
  /** Repeated right across the screen. */
  tile?: boolean;
  opacity?: number;
}

/** In the hero's own frame: the phone's top 390 x 404, which moves and scales as one. */
export interface HeroPiece {
  pic: string;
  at: Spot;
  /** Repeated down its height. */
  tile?: boolean;
  /** It floats: it moves a little when the sky does. */
  floats?: boolean;
  /** Over the reader's face. */
  front?: boolean;
}

export interface GroundPiece {
  /** A strip right across the screen… */
  pic?: string;
  tall: Spot;
  wide: Spot;
  /** …or a flat colour (a token) from its top to the foot of the screen. */
  fill?: string;
}

export interface HomeArt {
  sky: SkyPiece[];
  hero: HeroPiece[];
  /** The reader's face: its middle and size. */
  face?: { x: number; y: number; size: number; floats?: boolean };
  /** The way up is a ladder instead of numbered steps. */
  ladder?: boolean;
  /** What the hero stands in front of; the ground is in front of it. */
  horizon?: GroundPiece[];
  ground: GroundPiece[];
}

const flat = (fill: string, tall: number, wide: number): GroundPiece => ({ fill, tall: [0, tall, 0], wide: [0, wide, 0] });

const MEADOW: GroundPiece[] = [
  { pic: 'balloon/country', tall: [-150, 404, 800], wide: [-40, 268, 1360] },
  { pic: 'balloon/meadow-back', tall: [-120, 470, 840, 300], wide: [-160, 360, 1600, 290] },
  flat('--paper-balloon-ground', 640, 540),
  { pic: 'balloon/meadow-front', tall: [-90, 562, 800, 170], wide: [-20, 430, 1330, 215] },
];

/** Over the rooftops at night: Ladder to the Moon's own hills. Its ladder leans over them. */
const ROOFTOPS: GroundPiece[] = [
  { pic: 'ladder/night-1', tall: [-80, 330, 560], wide: [-60, 176, 900] },
  flat('--home-night-1', 410, 300),
  { pic: 'ladder/dusk-1', tall: [-120, 366, 600], wide: [-200, 226, 940] },
  flat('--home-night-2', 430, 330),
  { pic: 'ladder/dusk-2', tall: [-40, 404, 560], wide: [-40, 272, 900] },
  flat('--home-night-3', 470, 380),
  { pic: 'ladder/town', tall: [-150, 392, 640], wide: [-100, 236, 1000] },
];
const NIGHT_HILLS: GroundPiece[] = [
  { pic: 'ladder/green', tall: [-180, 520, 900, 200], wide: [-160, 392, 1400, 240] },
  flat('--home-night-ground', 686, 600),
];

const SUN: SkyPiece = { pic: 'balloon/sun', tall: [268, 40, 150], wide: [1090, -30, 210] };
const CLOUDS: SkyPiece[] = [
  { pic: 'balloon/clouds-low', tall: [-60, 96, 620], wide: [-40, 60, 900], tile: true },
  { pic: 'balloon/clouds-low', tall: [-330, 250, 700], wide: [560, 150, 900], tile: true, opacity: 0.8 },
];
const BIRDS: SkyPiece = { pic: 'balloon/birds', tall: [40, 150, 84], wide: [560, 70, 110] };
const BALLOON_SKY: SkyPiece[] = [SUN, ...CLOUDS, BIRDS, { pic: 'balloon/balloon-blue', tall: [316, 214, 44], wide: [1000, 120, 58] }];
const stars = (pic: string): SkyPiece[] => [
  { pic, tall: [0, 30, 390], wide: [0, 0, 420], tile: true },
  { pic, tall: [-160, 130, 390], wide: [180, 60, 420], tile: true, opacity: 0.7 },
];

/** Before a journey is picked, or for one that isn't in paper: the balloon's sky, without the balloon. */
export const NO_JOURNEY: HomeArt = { sky: BALLOON_SKY, hero: [], ground: MEADOW };

export const HOME_SCENES: Partial<Record<JourneyId, HomeArt>> = {
  hot_air_balloon: {
    sky: BALLOON_SKY,
    hero: [
      { pic: 'balloon/balloon', at: [142, 112, 190], floats: true },
      { pic: 'balloon/basket', at: [208, 334, 56], floats: true, front: true },
    ],
    face: { x: 235, y: 323, size: 32, floats: true },
    ground: MEADOW,
  },
  redwood_tree: {
    sky: [SUN, ...CLOUDS, { pic: 'redwood/butterfly-orange', tall: [44, 168, 44], wide: [560, 90, 60] }, { pic: 'redwood/butterfly-blue', tall: [96, 206, 32], wide: [650, 60, 44] }],
    hero: [
      { pic: 'redwood/branch-right', at: [252, 276, 132] },
      { pic: 'redwood/trunk', at: [194, 270, 102, 190], tile: true },
      { pic: 'redwood/crown', at: [122, 104, 246] },
      { pic: 'redwood/squirrel', at: [282, 262, 88] },
    ],
    face: { x: 345, y: 313, size: 22 },
    ground: MEADOW,
  },
  ocean_deep: {
    sky: [
      { pic: 'ocean/rays', tall: [-40, 0, 520], wide: [0, 0, 700], tile: true },
      { pic: 'ocean/turtle', tall: [26, 150, 74], wide: [580, 70, 100] },
      { pic: 'ocean/fish-gold', tall: [292, 66, 84], wide: [860, 100, 110] },
      { pic: 'ocean/fish-orange', tall: [18, 228, 62], wide: [1090, 50, 96] },
      { pic: 'ocean/bubbles', tall: [346, 160, 26], wide: [1010, 130, 34] },
    ],
    hero: [
      { pic: 'ocean/bubbles', at: [118, 142, 44], floats: true },
      { pic: 'ocean/sub', at: [146, 176, 182], floats: true },
      { pic: 'ocean/sub-front', at: [213.7, 234.3, 112], floats: true, front: true },
    ],
    face: { x: 244, y: 257.7, size: 40, floats: true },
    ground: MEADOW,
  },
  rocket_through_space: {
    sky: [
      ...stars('rocket/stars'),
      { pic: 'rocket/saturn', tall: [18, 140, 116], wide: [560, 50, 190] },
      { pic: 'rocket/planet-pink', tall: [334, 70, 42], wide: [1160, 60, 70] },
      { pic: 'rocket/star-warm', tall: [320, 196, 66], wide: [900, 90, 120] },
    ],
    hero: [
      { pic: 'rocket/flame', at: [215, 312, 60], floats: true },
      { pic: 'rocket/rocket', at: [166, 119, 158], floats: true },
      { pic: 'rocket/rocket-front', at: [220.8, 223, 47], floats: true, front: true },
    ],
    face: { x: 244, y: 249, size: 34, floats: true },
    ground: MEADOW,
  },
  ladder_to_the_moon: {
    sky: stars('ladder/stars'),
    hero: [
      { pic: 'ladder/moon', at: [196, 58, 170] },
      { pic: 'ladder/star-warm', at: [44, 176, 90] },
      { pic: 'ladder/climbing', at: [112, 234, 86], front: true },
    ],
    ladder: true,
    horizon: ROOFTOPS,
    ground: NIGHT_HILLS,
  },
  ocean_cliff: {
    sky: [
      { ...SUN, pic: 'cliff/sun' },
      ...CLOUDS,
      { pic: 'cliff/gull', tall: [36, 146, 54], wide: [560, 70, 80] },
      { pic: 'cliff/gannet', tall: [92, 190, 40], wide: [680, 110, 60] },
      { pic: 'cliff/sea', tall: [0, 372, 420], wide: [0, 236, 900], tile: true },
    ],
    hero: [
      { pic: 'cliff/arch', at: [164, 222, 216] },
      { pic: 'cliff/puffin', at: [222, 128, 122] },
    ],
    face: { x: 287, y: 201, size: 27 },
    ground: MEADOW,
  },
  rapunzel_tower: {
    sky: [
      { ...SUN, pic: 'tower/sun' },
      ...CLOUDS,
      { pic: 'tower/bluebird', tall: [48, 158, 58], wide: [580, 80, 80] },
      { pic: 'tower/far-hills', tall: [0, 356, 460], wide: [0, 200, 900], tile: true },
    ],
    hero: [
      { pic: 'tower/wall', at: [162, 226, 150, 230], tile: true },
      { pic: 'tower/rapunzel', at: [199, 240, 78] },
      { pic: 'tower/roof', at: [134, 112, 206] },
      { pic: 'tower/frog', at: [292, 298, 96] },
    ],
    face: { x: 340, y: 363, size: 21 },
    ground: MEADOW,
  },
  skyscraper: {
    sky: [
      { pic: 'skyscraper/moon', tall: [290, 44, 96], wide: [1120, 20, 150] },
      { pic: 'skyscraper/stars', tall: [0, 0, 390], wide: [0, 0, 420], tile: true },
      { pic: 'skyscraper/far', tall: [-40, 262, 420], wide: [0, 90, 640], tile: true },
      { pic: 'skyscraper/near', tall: [20, 318, 420], wide: [100, 170, 640], tile: true },
    ],
    hero: [
      { pic: 'skyscraper/body', at: [148, 226, 190, 220], tile: true },
      { pic: 'skyscraper/roof', at: [143, 108, 200] },
      { pic: 'skyscraper/floor-1', at: [150, 232, 186] },
      { pic: 'skyscraper/floor-3', at: [150, 298, 186] },
      { pic: 'skyscraper/cradle-back', at: [186, 262, 116], floats: true },
      { pic: 'skyscraper/cradle-front', at: [186, 262, 116], floats: true, front: true },
    ],
    face: { x: 244, y: 297, size: 32, floats: true },
    ground: MEADOW,
  },
};

/** The numbered steps up to the hero, the last one first, in its frame; the fourth is for a wide screen. */
export const STEP_SPOTS: { tall: Spot; wide: Spot }[] = [
  { tall: [115, 297, 42], wide: [104.2, 223.8, 37] },
  { tall: [79, 351, 42], wide: [73.6, 267.3, 37] },
  { tall: [41, 403, 42], wide: [39.8, 309.2, 37] },
  { tall: [0, 0, 0], wide: [1.1, 349.4, 37] },
];
/** The ladder: its foot and its top, in the hero's frame, and its rungs, from the ground up. */
export const RUNGS = 9;

const STEP = 'redwood/step-read';
const SQUIRREL = 'redwood/squirrel';

/** Every picture a home shows. */
export const homePictures = (art: HomeArt): string[] => [
  ...new Set([...art.sky, ...art.hero, ...(art.horizon ?? []), ...art.ground].flatMap((piece) => (piece.pic ? [piece.pic] : [])).concat(art.ladder || !art.hero.length ? [] : [STEP], SQUIRREL)),
];
