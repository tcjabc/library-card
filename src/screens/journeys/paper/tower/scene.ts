import { CLOSE, gapFor, hopPath, type Layout, type PaperScene, type Passer, type Piece } from '../../../../journeys/paperScene';
import { drift, every } from '../sceneParts';

/** Rapunzel's Tower in cut paper: a loose stone a book, left and right by turns, from beside the chained door to the window. */

/** From the top of the world to the sill's number, and from the first stone's to the world's foot. */
const ABOVE = 500;
const BELOW = 300;
/** The tower's middle, left of the track's, and the two columns of stones. */
const TOWER = -20;
const LEFT = -82;
const RIGHT = 18;
const ACROSS = RIGHT - LEFT;
/** The frog's feet above a stone's number and the sill's, and the wall's top above that. */
const FEET = 27;
const WALL_TOP = 197;
/** Where the ivy window is, as its label is: a share of the way. */
const IVY_WINDOW = 11 / 15;

const apart = (steps: number): number => Math.min(200, gapFor(steps));
/** By turns, the last one but one on the right. */
const onLeft = (step: number, steps: number): boolean => (steps - step) % 2 === 0;

function layout(steps: number): Layout {
  const gap = apart(steps);
  const disc = (step: number) => ({ x: step === steps ? TOWER : onLeft(step, steps) ? LEFT : RIGHT, y: ABOVE + (steps - step) * gap });
  const first = disc(1).y;
  const last = disc(steps).y;
  const foot = first + 198;
  const window = Math.round(IVY_WINDOW * steps);
  // The ivy up both edges of the tower, over the treetops: its ends trailing.
  const ivy = (x: number, from: number, to: number): Piece[] => {
    const [low, high] = [disc(from * steps).y, disc(to * steps).y];
    const height = Math.max(120, Math.round((low - high) / 120) * 120);
    return [
      { pic: 'ivy', x, y: low - height, h: height, tile: 'y' },
      { pic: 'ivy-tip', x, y: low - height - 149 },
      { pic: 'ivy-tail', x, y: low - 1 },
    ];
  };
  return {
    steps,
    height: first + BELOW,
    disc,
    rest: (step) => (step <= 0 ? { x: -93, y: first + 194, side: 1 } : step === steps ? { x: -91, y: last - 25, side: 1 } : { x: disc(step).x, y: disc(step).y - FEET, side: 1 }),
    // On the start stone, clear of the Hop! button in the corner.
    start: { x: -91, y: first + 206 },
    end: { x: TOWER, y: last - 398 },
    under: [
      { pic: 'wall', x: TOWER + 2, y: last - WALL_TOP, h: foot + 20 - last + WALL_TOP, tile: 'y' },
      ...Array.from({ length: steps - 1 }, (_, i): Piece => ({ pic: `wall-${onLeft(i + 1, steps) ? 'left' : 'right'}-${((i * 2) % 3) + 1}`, x: TOWER, y: disc(i + 1).y - 53 })),
      { pic: 'rapunzel', x: -15, y: last - 183 },
      { pic: 'roof', x: TOWER, y: last - 369 },
      ...(window > 0 && window < steps ? [{ pic: 'ivy-window', x: disc(window).x + (onLeft(window, steps) ? ACROSS : -ACROSS), y: disc(window).y - 73 }] : []),
      ...(steps < 8 ? [] : [...ivy(-139, 0.3, 0.62), ...ivy(101, 0.27, 0.68)]),
      { pic: 'door', x: 13, y: first + 44 },
    ],
    over: [
      { pic: 'braid', x: 59, y: last - 41, sway: true },
      { pic: 'ground', y: first + 184, tile: 'x' },
      { pic: 'start-stone', x: -91, y: first + 186 },
    ],
    step: (step, read) => {
      const { x, y } = disc(step);
      return [step === steps ? { pic: read ? 'sill-read' : 'sill', x: x + 4, y: y - 35 } : { pic: `stone-${(step % 2) + 1}${read ? '' : '-pale'}`, x: x + 2, y: y - 36 }];
    },
    plain: { track: { y: last, h: foot - last, without: 'wall' }, ground: { y: first + 200, without: 'ground' } },
    finish: { x: -91, y: last - 25 },
    zoom: { top: last - 345, above: 0 },
  };
}

const passers = (at: Layout): Passer[] => [
  ...every(at, 4, 0.8, (y, i): Passer => ({ pic: 'bluebird', w: 74, h: 50, at: y + 60, factor: 1.2, side: i % 2 ? 1 : -1, x: i % 2 ? -180 : 148, drift: 26, idle: 'bob' })),
  ...every(at, 4, 2, (y, i): Passer => ({ pic: 'petals', w: 80, h: 130, at: y - 50, factor: 1.35, side: i % 2 ? 1 : -1, x: i % 2 ? -172 : 146, drift: 22, flip: i % 2 === 1 })),
  // Close and blurred, among the treetops only: a leafy branch at the view's left edge.
  ...every(at, 7, 4.6, (y): Passer => ({ pic: 'close-branch', w: 300, h: 260, at: y, factor: CLOSE, side: -1, edge: -40 }), [0.25, 0.5]),
];

const POP = 'cubic-bezier(0.3, 1.5, 0.5, 1)';

export const scene: PaperScene = {
  theme: 'rapunzel_tower',
  direction: 'up',
  layout,
  // A book stands across from its stone: on the sill's right end at the top.
  cover: (step, { steps }) => (step === steps ? { x: 93, y: -84, side: 1 } : { x: 79, y: -46, side: onLeft(step, steps) ? 1 : -1 }),
  // The first label is beside the door it names, down at the foot; the others are under their stones, clear of the frog.
  tag: (step, { steps, disc }, first) => {
    if (first) return { x: -94 - disc(step).x, y: disc(1).y + 92 - disc(step).y, side: 1, middle: true };
    return step === steps ? { x: -70, y: 24, side: 1, middle: true } : { x: 0, y: 29, side: 1, middle: true };
  },
  sky: { pic: 'sky', span: 2 },
  layers: [
    { factor: 0.06, air: true, pieces: () => [{ pic: 'sun', x: 152, top: 176 }] },
    // The country stays when the view zooms out: it's all there is to see round the tower.
    { ...drift({ direction: 'up', layout }, 0.3, 170, (share, i) => ({ pic: share > 0.5 ? 'cloud-pink' : 'cloud', x: [-168, 160, -330, 172, -158, 400, 150, -460][i % 8] })), air: true },
    {
      factor: 0.16,
      air: true,
      pieces: () => [
        { pic: 'far-hills', top: -346, tile: 'x' },
        { pic: 'castle', x: -166, top: -398 },
      ],
    },
    { factor: 0.22, air: true, pieces: () => [{ pic: 'trees', top: -286, tile: 'x', fill: { token: '--paper-tower-green', h: 160 } }] },
  ],
  wide: [],
  passers,
  traveller: {
    art: [
      { pic: 'frog', x: 0, y: -88, when: ['start', 'way'] },
      { pic: 'frog-crowned', x: 0, y: -88, when: ['finish'] },
    ],
    badge: { x: 0, y: -15, size: 24, font: 15 },
    box: { x: -54, y: -88, w: 108, h: 104 },
    path: hopPath,
    moving: 0.82,
    idle: 'breathe',
    height: 62,
    least: 0.55,
    emoji: '🐸',
  },
  payoff: {
    after: 100,
    ms: 620,
    // One more hop, for joy; then she reaches out with its crown.
    path: hopPath,
    change: 1080,
    stay: ({ steps, disc }) => {
      const y = disc(steps).y - 25;
      return [
        { pic: 'arm', x: -44, y: y - 34, after: 760, ms: 360, from: { x: 26, y: 6, scale: 0.7 }, easing: POP },
        { pic: 'sparks', x: -92, y: y - 118, after: 1100, ms: 420, from: { y: 24, scale: 0.4 }, easing: POP },
      ];
    },
  },
  view: { last: 0.437, lastY: ({ steps, disc }) => disc(steps).y, clear: 300 },
  stars: { half: 170 },
  top: { start: '--paper-tower-start', finish: '--paper-tower-top', wide: '--paper-tower-top' },
  colours: { sky: '--paper-tower-sky', ground: '--paper-tower-ground', track: '--paper-tower-wall' },
  needed: ['wall', 'frog'],
  later: ['frog-crowned', 'arm', 'sparks'],
  unfinished: ['stone-1-pale', 'stone-2-pale', 'sill'],
};
