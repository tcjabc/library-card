import { CLOSE, gapFor, glidePath, type Layout, type PaperScene, type Passer } from '../../../../journeys/paperScene';
import { chainStep, drift, every, whenAt } from '../sceneParts';

/** Hot-Air Balloon in cut paper: a chain up from a meadow, a link a book, and the balloon tied to it, up through the clouds until it floats free. */

/** From the top of the world to the last link, and from the first link to the world's foot. */
const ABOVE = 480;
const BELOW = 262;
/** The balloon's middle, left of the chain; its place is its basket's floor, a little under its link. */
const BESIDE = -123;
const FLOOR = 15;

function layout(steps: number): Layout {
  const gap = gapFor(steps);
  const disc = (step: number) => ({ x: 0, y: ABOVE + (steps - step) * gap });
  const first = disc(1).y;
  const last = disc(steps).y;
  return {
    steps,
    height: first + BELOW,
    disc,
    rest: (step) => ({ x: BESIDE, y: step <= 0 ? first + 114 : disc(step).y + FLOOR, side: 1 }),
    start: { x: 0, y: first + 112 },
    end: { x: 0, y: last - 300 },
    under: [
      { pic: 'meadow-back', y: first + 70, tile: 'x' },
      { pic: 'mooring', x: -90, y: first + 54 },
    ],
    over: [
      { pic: 'clasp', y: last - 74 },
      { pic: 'meadow-front', y: first + 104, tile: 'x' },
    ],
    // The first link's small ones go down to the hook.
    step: (step, read) => chainStep({ steps, disc }, step, read, { tail: step === 1 ? 108 : gap }),
    plain: { track: { y: last, h: first - last + 80, without: 'link-read' }, ground: { y: first + 104, without: 'meadow-front' } },
    finish: { x: -29, y: last - 113 },
    zoom: { top: last - 113, above: 231 },
  };
}

const passers = (at: Layout): Passer[] => [
  { pic: 'kite', w: 72, h: 196, at: whenAt(at, 1.2), factor: 1.18, side: 1, x: 150, drift: 16, idle: 'bob' },
  ...every(at, 4.2, 3, (y, i): Passer => {
    const [pic, w, h] = ([['balloon-blue', 66, 96], ['balloon-green', 76, 111], ['balloon-plum', 82, 120]] as const)[i % 3];
    return { pic, w, h, at: y, factor: 1.18, side: i % 2 ? 1 : -1, x: i % 2 ? -150 : 150, drift: 12, idle: 'bob' };
  }, [0.2, 0.62]),
  ...every(at, 2.4, 1, (y, i): Passer => ({ pic: 'birds', w: 170, h: 110, at: y, factor: 1.25, side: i % 2 ? 1 : -1, x: i % 2 ? 160 : -150, drift: 30, flip: i % 2 === 1, idle: 'bob' }), [0.62, 0.9]),
  ...every(at, 6, 2, (y, i): Passer => ({ pic: 'close-cloud', w: 420, h: 260, at: y, factor: CLOSE, side: i % 2 ? 1 : -1, edge: 0 }), [0.25, 0.95]),
];

const way = { direction: 'up' as const, layout };

export const scene: PaperScene = {
  theme: 'hot_air_balloon',
  ...way,
  cover: () => ({ x: 42, y: -30, side: 1 }),
  tag: () => ({ x: 38, y: 36, side: 1 }),
  sky: { pic: 'sky', span: 3 },
  layers: [
    { factor: 0.06, air: true, pieces: () => [{ pic: 'sun', x: 105, top: 215 }] },
    drift(way, 0.25, 190, (share, i) => (share > 0.86 ? null : { pic: 'clouds-far', x: (i * 370) % 960, tile: 'x' })),
    // Low cloud, then thick, then thin again among the birds, and clear sky above.
    drift(way, 0.45, 210, (share, i) => (share < 0.08 || share > 0.8 ? null : { pic: share > 0.3 && share < 0.62 ? 'clouds-thick' : 'clouds-low', x: (i * 410) % 960, tile: 'x' })),
    { factor: 0.12, pieces: () => [{ pic: 'stars', at: 1, v: 0.12, tile: 'x' }] },
    { factor: 0.8, pieces: () => [{ pic: 'banks', at: 1, v: 0.78, tile: 'x' }] },
    { factor: 0.45, pieces: () => [{ pic: 'country', top: -374, tile: 'x', fill: { token: '--paper-balloon-field', h: 200 } }] },
  ],
  wide: [
    { pic: 'wide-fields', h: 260, most: 0.3 },
    { pic: 'wide-clouds', h: 220, most: 0.24, up: 0.3 },
    { pic: 'wide-clouds', h: 150, most: 0.16, up: 0.58 },
  ],
  passers,
  traveller: {
    art: [
      { pic: 'balloon', x: 0, y: -236.5 },
      { pic: 'basket', x: 0, y: -35.5, front: true },
      { pic: 'ropes-start', x: 10, y: -100, front: true, when: ['start'] },
      { pic: 'tie', x: 63, y: -27, front: true, when: ['way'] },
      { pic: 'loose', x: 45, y: -23, front: true, when: ['finish'] },
    ],
    badge: { x: 0, y: -40, size: 34 },
    box: { x: -88, y: -236, w: 176, h: 250 },
    path: glidePath,
    moving: 0.92,
    idle: 'bob',
    height: 231,
    least: 0.42,
    grown: 1.22,
    emoji: '🎈',
  },
  payoff: {
    after: 250,
    ms: 1450,
    path: glidePath,
    change: 250,
    stay: ({ steps, disc }) => {
      const { y } = disc(steps);
      const rise = { ms: 1300, from: { y: 260 }, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' };
      return [
        { pic: 'balloon-blue', x: -153, y: y - 444, after: 300, ...rise },
        { pic: 'balloon-green', x: 123, y: y - 389, after: 450, ...rise },
        { pic: 'balloon-plum', x: -170, y: y - 132, after: 200, ...rise },
        { pic: 'birds', x: -118, y: y - 250, after: 300, ms: 1500, from: { x: -160, y: 60 }, flip: true },
        { pic: 'top-banks', y: y + 140, tile: 'x', after: 200, ms: 1500, from: { y: 220 } },
      ];
    },
  },
  view: { last: 0.72, lastY: ({ steps, disc }) => disc(steps).y, clear: 360 },
  stars: { half: 150 },
  top: { start: '--paper-balloon-start', finish: '--paper-balloon-top', wide: '--paper-balloon-top' },
  colours: { sky: '--paper-balloon-sky', ground: '--paper-balloon-ground', track: '--paper-balloon-track' },
  needed: ['link-read', 'balloon'],
  later: ['wide-fields', 'wide-clouds', 'top-banks', 'loose'],
  unfinished: ['link-unread', 'chain-unread', 'ropes-start'],
};
