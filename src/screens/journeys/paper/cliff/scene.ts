import { CLOSE, gapFor, hopPath, type Layout, type PaperScene, type Passer, type Piece } from '../../../../journeys/paperScene';
import { drift, whenAt } from '../sceneParts';

/** Ocean Cliff in cut paper: a ledge a book, left and right by turns, from a rock in the waves to the nest below the clifftop. */

/** From the top of the world to the last ledge's number, and from the first one's to the world's foot. */
const ABOVE = 500;
const BELOW = 252;
/** A ledge's middle, right or left; the last one, wider, has its number and its nest here. */
const RIGHT = 69;
const LEFT = -87;
const LAST = 30;
const NEST = 111;
/** The puffin's feet above a number, and the clifftop above the last one. */
const FEET = 21;
const TOP = 120;
/** The cliff's edge over the sea. */
const EDGE = -127;

const apart = (steps: number): number => Math.min(200, gapFor(steps));
/** By turns, the last one but one on the left. */
const onRight = (step: number, steps: number): boolean => (steps - step) % 2 === 0;

function layout(steps: number): Layout {
  const gap = apart(steps);
  const disc = (step: number) => ({ x: step === steps ? LAST : onRight(step, steps) ? RIGHT : LEFT, y: ABOVE + (steps - step) * gap });
  const first = disc(1).y;
  const last = disc(steps).y;
  const cliff = last - TOP;
  return {
    steps,
    height: first + BELOW,
    disc,
    rest: (step) => {
      if (step <= 0) return { x: -89, y: first + 126, side: 1 };
      if (step === steps) return { x: 2, y: last - FEET, side: 1 };
      return onRight(step, steps) ? { x: RIGHT + 42, y: disc(step).y - FEET, side: -1 } : { x: LEFT - 42, y: disc(step).y - FEET, side: 1 };
    },
    start: { x: -85, y: first + 164 },
    end: { x: -20, y: last - 392 },
    under: [
      { pic: 'arch', x: -192, y: first - 136 },
      { pic: 'face', x: -45, y: cliff + 6, h: first + 214 - cliff, onward: true },
      { pic: 'edge', x: EDGE + 65, y: cliff + 6, h: first + 214 - cliff, tile: 'y' },
      { pic: 'lighthouse', x: 97, y: cliff - 222 },
      { pic: 'turf-end', x: -54, y: cliff - 46 },
      { pic: 'turf', x: 11, y: cliff - 46, h: 96, onward: true },
      ...perches(steps).map((step): Piece => ({ pic: 'booby', x: onRight(step, steps) ? -76 : 122, y: disc(step).y - 62, flip: !onRight(step, steps) })),
    ],
    over: [
      { pic: 'nest', x: NEST, y: last - 48 },
      { pic: 'waves-1', y: first + 56, tile: 'x' },
      { pic: 'splash', x: 118, y: first - 14 },
      { pic: 'rock', x: -80, y: first + 112 },
      { pic: 'splash', x: 12, y: first + 60, w: 184, h: 109 },
      { pic: 'splash', x: -176, y: first + 90, w: 150, h: 89 },
      { pic: 'waves-2', y: first + 148, tile: 'x' },
    ],
    step: (step, read) => {
      const pale = read ? '' : '-pale';
      const { x, y } = disc(step);
      return [step === steps ? { pic: `ledge-top${pale}`, x: x + 22, y: y - 46 } : { pic: `ledge${step % 3 ? '' : '-thrift'}${pale}`, x, y: y - 46 }];
    },
    plain: { track: { y: last, h: first - last + 142, without: 'edge' }, ground: { y: first + 72, without: 'waves-1' } },
    finish: { x: 15, y: last - FEET },
    zoom: { top: cliff - 180, above: 0 },
  };
}

/** Beside which ledges a booby sits on a lump of rock of its own: clear of the labels. */
const perches = (steps: number): number[] => (steps < 8 ? [] : [Math.round(steps * 0.36), ...(steps >= 12 ? [Math.round(steps * 0.36) + 1] : [])]);

/** The seabirds, by how high up it is: gulls, then boobies and gannets, and gulls again at the top. */
const birdAt = (share: number): string => (share < 0.25 || share > 0.78 ? 'gull' : share < 0.45 ? 'booby-flying' : 'gannet');

function passers(at: Layout): Passer[] {
  const { steps } = at;
  // Level with a ledge on its own side, so it's never in front of the puffin while that rests on one.
  const beside = (step: number, right: boolean) => {
    const near = Math.min(Math.max(Math.round(step), 1), steps - 1);
    return whenAt(at, onRight(near, steps) === right ? near : near + 1) - 20;
  };
  const list: Passer[] = [];
  for (let step = 1, i = 0; step < steps; step += 3.4, i++) {
    const right = i % 2 === 0;
    list.push({ pic: birdAt(step / steps), w: 78, h: 62, at: beside(step, right), factor: 1.2, side: right ? -1 : 1, x: right ? 128 : -160, drift: 22, idle: 'bob' });
  }
  // Now and then a gannet dives.
  for (let step = steps * 0.56; step < steps * 0.8; step += 6) list.push({ pic: 'dive', w: 40, h: 152, at: beside(step, false) - 20, factor: 1.45, side: -1, x: -172 });
  return [
    ...list,
    // Close and blurred: spray low down, and grass near the top.
    { pic: 'close-spray', w: 300, h: 260, at: whenAt(at, 1) + 190, factor: CLOSE, side: 1, edge: -10 },
    { pic: 'close-grass', w: 260, h: 260, at: whenAt(at, steps) + 142, factor: CLOSE, side: 1, edge: -20 },
  ];
}

const POP = 'cubic-bezier(0.3, 1.5, 0.5, 1)';

export const scene: PaperScene = {
  theme: 'ocean_cliff',
  direction: 'up',
  layout,
  cover: (step, { steps }) => (step === steps ? { x: 50, y: -82, side: -1 } : { x: 30, y: -81, side: onRight(step, steps) ? -1 : 1 }),
  tag: (step, { steps }) => (step === steps ? { x: 103, y: -28, side: -1 } : { x: onRight(step, steps) ? 86 : 104, y: -28, side: onRight(step, steps) ? -1 : 1 }),
  sky: { pic: 'sky', span: 1 },
  layers: [
    { factor: 0.02, air: true, pieces: () => [{ pic: 'sun', x: -130, top: 215 }] },
    // Behind the sea, so they go down past its edge.
    { ...drift({ direction: 'up', layout }, 0.3, 230, (_, i) => ({ pic: 'cloud', x: [-155, -390, -120, -300, -170, -520][i % 6] })), air: true },
    {
      factor: 0.06,
      air: true,
      pieces: () => [
        { pic: 'sea', top: -258, tile: 'x', fill: { token: '--paper-cliff-sea', h: 120 } },
        { pic: 'stacks', x: -158, top: -336 },
        { pic: 'stacks', x: -430, top: -330, flip: true },
      ],
    },
  ],
  wide: [],
  passers,
  traveller: {
    art: [{ pic: 'puffin', x: 6, y: -88 }],
    badge: { x: 10, y: -26, size: 24, font: 15 },
    box: { x: -46, y: -88, w: 104, h: 104 },
    path: hopPath,
    moving: 0.82,
    turns: true,
    idle: 'breathe',
    height: 80,
    least: 0.5,
    emoji: '🐧',
  },
  payoff: {
    after: 100,
    ms: 620,
    path: hopPath,
    // The nest's other two pop up behind its twigs.
    stay: ({ steps, disc }) => {
      const y = disc(steps).y - FEET;
      return [
        { pic: 'mate', x: NEST + 10, y: y - 82, after: 560, ms: 420, from: { y: 40, scale: 0.4 }, easing: POP },
        { pic: 'chick', x: NEST - 24, y: y - 40, after: 760, ms: 420, from: { y: 26, scale: 0.4 }, easing: POP },
        { pic: 'nest', x: NEST, y: y - 27, after: 520, ms: 20, from: {} },
        { pic: 'hearts', x: 66, y: y - 84, after: 1120, ms: 420, from: { y: 26, scale: 0.3 }, easing: POP },
      ];
    },
  },
  view: { last: 0.524, lastY: ({ steps, disc }) => disc(steps).y, clear: 330 },
  stars: { half: 170 },
  top: { start: '--paper-cliff-top', finish: '--paper-cliff-top', wide: '--paper-cliff-top' },
  colours: { sky: '--paper-cliff-sky', ground: '--paper-cliff-sea', track: '--paper-cliff-rock' },
  needed: ['edge', 'puffin'],
  later: ['mate', 'chick', 'hearts'],
  unfinished: ['ledge-pale', 'ledge-thrift-pale', 'ledge-top-pale'],
};
