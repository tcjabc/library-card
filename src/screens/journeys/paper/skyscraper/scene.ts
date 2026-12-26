import { CLOSE, gapFor, glidePath, type FinishPiece, type Layout, type PaperScene, type Passer, type Piece, STEP } from '../../../../journeys/paperScene';
import { drift, every } from '../sceneParts';

/** Skyscraper in cut paper: a floor a book, each lit once it's read, from the lobby to the roof in a window cleaner's cradle. */

/** From the top of the world to the last floor's number, and from the first one's to the world's foot. */
const ABOVE = 500;
const BELOW = 296;
/** Where the cradle hangs, left of the numbers, and its floor below a number's middle. */
const CRADLE = -81;
const FLOOR = 38;
/** The roof above the last number, and the pavement below the first one. */
const ROOF = 68;
const PAVEMENT = 194;
const FLOORS = 5;
/** Where the observation deck is, as its label is: a share of the way. */
const DECK = 9 / 12;
/** How many floors' windows light up one after the other at the finish; any below come on together, out of sight. */
const WAVE = 6;

const apart = (steps: number): number => Math.min(200, gapFor(steps));

function layout(steps: number): Layout {
  const gap = apart(steps);
  const disc = (step: number) => ({ x: 0, y: ABOVE + (steps - step) * gap });
  const first = disc(1).y;
  const last = disc(steps).y;
  const roof = last - ROOF;
  const deck = Math.round(DECK * steps);
  return {
    steps,
    height: first + BELOW,
    disc,
    rest: (step) => (step <= 0 ? { x: CRADLE, y: first + PAVEMENT + 10, side: 1 } : { x: CRADLE, y: disc(step).y + FLOOR, side: 1 }),
    start: { x: CRADLE, y: first + PAVEMENT + 18 },
    end: { x: 0, y: last - 420 },
    under: [
      { pic: 'body', x: 6, y: roof + 4, h: first + PAVEMENT - roof, tile: 'y' },
      { pic: 'roof', x: 3, y: roof - 168 },
      { pic: 'lobby', x: 3, y: first + 50 },
      { pic: 'street', y: first + PAVEMENT - 4, tile: 'x' },
      { pic: 'lamp', x: -165, y: first + 70 },
      { pic: 'lamp', x: 165, y: first + 70 },
      { pic: 'taxi', x: 98, y: first + 200 },
      { pic: 'bus', x: -123, y: first + 234 },
    ],
    over: [
      ...(deck > 0 && deck < steps ? [{ pic: 'deck', x: 3, y: disc(deck).y + 6 }] : []),
      { pic: 'cables', x: CRADLE, y: roof - 114, h: first + 128 - roof + 114, tile: 'y' },
    ],
    step: (step, read): Piece[] => [{ pic: `floor-${(step % FLOORS) + 1}${read ? '' : '-dark'}`, x: 3, y: disc(step).y - 46 }],
    plain: { track: { y: last, h: first + PAVEMENT - last, without: 'body' }, ground: { y: first + PAVEMENT, without: 'street' } },
    finish: { x: CRADLE, y: roof + 2 },
    zoom: { top: roof - 170, above: 0 },
  };
}

const passers = (at: Layout): Passer[] => [
  ...every(at, 4, 0.8, (y, i): Passer => ({ pic: 'pigeon', w: 66, h: 46, at: y + 90, factor: 1.2, side: i % 2 ? -1 : 1, x: i % 2 ? 162 : -178, drift: 24, idle: 'bob' }), [0, 0.7]),
  ...every(at, 9, 2, (y): Passer => ({ pic: 'helicopter', w: 112, h: 62, at: y - 60, factor: 1.25, side: 1, x: -168, drift: 40, idle: 'bob' }), [0.5, 0.8]),
  { pic: 'plane', w: 158, h: 42, at: at.disc(at.steps).y - 560, factor: 1.15, side: -1, x: 60, drift: 60 },
  // Close and blurred, half way up: a crane's hook at the view's right edge.
  ...every(at, 9, 2.6, (y): Passer => ({ pic: 'close-hook', w: 130, h: 290, at: y - 60, factor: CLOSE, side: 1, edge: 14 }), [0.4, 0.75]),
];

export const scene: PaperScene = {
  theme: 'skyscraper',
  direction: 'up',
  layout,
  cover: () => ({ x: 35, y: -30, side: 1 }),
  // The first label is beside the doors it names, down at the foot.
  tag: (step, { disc }, first) => (first ? { x: 89, y: disc(1).y + 114 - disc(step).y, side: 1, middle: true } : { x: 31, y: 33, side: 1 }),
  sky: { pic: 'sky', span: 2 },
  layers: [
    {
      // The night's things, which come down into view on the way up.
      factor: 0.3,
      air: true,
      pieces: () => [
        { pic: 'stars', tile: 'x', at: 1, v: 0.32 },
        { pic: 'moon', x: -129, at: 1, v: 0.18 },
      ],
    },
    { ...drift({ direction: 'up', layout }, 0.3, 210, (share, i) => (share > 0.72 ? null : { pic: 'cloud', x: [-175, 178, -340, 165, -165, 390, 180, -470][i % 8] })), air: true },
    { factor: 0.12, air: true, pieces: () => [{ pic: 'far', top: -434, tile: 'x' }] },
    { factor: 0.16, air: true, pieces: () => [{ pic: 'near', top: -324, tile: 'x' }] },
  ],
  wide: [],
  passers,
  traveller: {
    art: [
      { pic: 'cradle-back', x: 0, y: -86 },
      { pic: 'cradle-front', x: 0, y: -86, front: true },
    ],
    badge: { x: 0, y: -47, size: 34 },
    box: { x: -64, y: -86, w: 128, h: 96 },
    path: glidePath,
    moving: 0.9,
    height: 84,
    least: 0.5,
    emoji: '🪟',
  },
  payoff: {
    after: 100,
    ms: 900,
    path: glidePath,
    // Every window lights, floor by floor from the top.
    stay: ({ steps, disc }) => {
      const floor = (step: number, i: number): FinishPiece => ({ pic: 'light', x: 3, y: disc(step).y - 60, after: 780 + i * 110, ms: 440, from: {} });
      const wave = Array.from({ length: Math.min(steps, WAVE) }, (_, i) => floor(steps - i, i));
      return steps > WAVE ? [...wave, { ...floor(steps - WAVE, WAVE), h: (steps - WAVE) * STEP, tile: 'y' }] : wave;
    },
  },
  view: { last: 0.547, lastY: ({ steps, disc }) => disc(steps).y, clear: 240 },
  stars: { half: 170 },
  top: { start: '--paper-skyscraper-start', finish: '--paper-skyscraper-top', wide: '--paper-skyscraper-top' },
  colours: { sky: '--paper-skyscraper-sky', ground: '--paper-skyscraper-ground', track: '--paper-skyscraper-brick' },
  needed: ['body', 'cradle-front'],
  later: ['light'],
  unfinished: Array.from({ length: FLOORS }, (_, i) => `floor-${i + 1}-dark`),
};
