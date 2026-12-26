import { CLOSE, gapFor, type Layout, type PaperScene, type Passer, type Place, STEP } from '../../../../journeys/paperScene';
import { every, shareAt, whenAt } from '../sceneParts';

/** Ladder to the Moon in cut paper: a rung a book, from a front door over the rooftops and the clouds, to a flag on the moon. */

/** From the top of the world to the last rung, and from the first rung to the world's foot. */
const ABOVE = 500;
const BELOW = 234;
/** The ladder's middle, left of the numbers; the plain rungs are this far apart, so every book's gap is so many of them. */
const LADDER = -39;
const PLAIN = 26;
const apart = (steps: number): number => Math.min(STEP * 2, Math.floor(gapFor(steps) / PLAIN) * PLAIN);
/** Where the astronaut climbs, and how far above a rung its feet are. */
const CLIMBS = -65;
const FEET = 7;
/** The moon's top edge above the last rung, how far down to its middle, and that middle across. */
const TOP = 78;
const RADIUS = 240;
const MOON = -27;
const COLOURS = ['red', 'orange', 'green', 'blue', 'purple'] as const;

function layout(steps: number): Layout {
  const gap = apart(steps);
  const disc = (step: number) => ({ x: 0, y: ABOVE + (steps - step) * gap });
  const first = disc(1).y;
  const last = disc(steps).y;
  return {
    steps,
    height: first + BELOW,
    disc,
    // Hand over hand: it changes sides on every rung.
    rest: (step) => (step <= 0 ? { x: -133, y: first + 174, side: 1 } : { x: CLIMBS, y: disc(step).y - FEET, side: (steps - step) % 2 ? -1 : 1 }),
    start: { x: LADDER, y: first + 150 },
    end: { x: 0, y: last - 330 },
    under: [
      { pic: 'dusk-1', y: first - 426, tile: 'x', fill: { token: '--paper-ladder-dusk-1', h: 90 } },
      { pic: 'dusk-2', y: first - 298, tile: 'x', fill: { token: '--paper-ladder-dusk-2', h: 80 } },
      { pic: 'dusk-3', y: first - 186, tile: 'x', fill: { token: '--paper-ladder-dusk-3', h: 60 } },
      { pic: 'dusk-4', y: first - 98, tile: 'x' },
      { pic: 'town', y: first - 70, tile: 'x' },
      { pic: 'green', y: first + 88, tile: 'x' },
      { pic: 'path', x: -173, y: first + 106 },
      { pic: 'home', x: -178, y: first - 154 },
      { pic: 'moon-glow', x: MOON, y: last - TOP + RADIUS - 320 },
      { pic: 'hooks', x: LADDER, y: last - TOP - 34 },
      { pic: 'moon', x: MOON, y: last - TOP - 20 },
      { pic: 'rungs', x: LADDER, y: last - 62, h: first - last + 205, tile: 'y', near: true },
      { pic: 'rails', x: LADDER, y: last - 58, h: first - last + 200, tile: 'y' },
    ],
    over: [
      { pic: 'hooks-front', x: LADDER, y: last - TOP - 34 },
      { pic: 'garden', y: first + 160, tile: 'x' },
    ],
    step: (step, read) => [{ pic: `rung-${read ? COLOURS[step % COLOURS.length] : 'unread'}`, x: LADDER, y: disc(step).y - 28 }],
    plain: { track: { y: last, h: first - last + 142, without: 'rails' }, ground: { y: first + 114, without: 'green' } },
    finish: { x: -53, y: last - TOP + 6 },
    zoom: { top: last - TOP + 6, above: 110 },
  };
}

const passers = (at: Layout): Passer[] => [
  { pic: 'birds', w: 80, h: 60, at: whenAt(at, 0.5) - 330, factor: 1.2, side: 1, x: 118, drift: 20, idle: 'bob' },
  ...every(at, 8, 2, (y, i): Passer => ({ pic: 'satellite', w: 110, h: 86, at: y, factor: 1.15, side: i % 2 ? 1 : -1, x: i % 2 ? 145 : -165, drift: 20 }), [0.55, 0.9]),
  ...every(at, 8, 3, (y): Passer => ({ pic: 'station', w: 134, h: 98, at: y, factor: 1.12, side: 1, x: 118, drift: 10 }), [0.74, 0.94]),
  ...every(at, 3.4, 2, (y, i): Passer => (i % 2 ? { pic: 'star-cool', w: 96, h: 54, at: y, factor: 1.3, side: -1, x: -160, drift: 40 } : { pic: 'star-warm', w: 120, h: 66, at: y, factor: 1.3, side: 1, x: 125, drift: -40 }), [0.42, 0.74]),
  // Close and blurred, low down only: a cloud at the view's edge.
  ...every(at, 4, 1, (y, i): Passer => ({ pic: 'close-cloud', w: 340, h: 230, at: y, factor: CLOSE, side: i % 2 ? 1 : -1, edge: -44 }), [0.3, 0.46]),
];

/** From rung to rung in two pulls, leaning to the hand that's holding. */
const climb = (from: Place, to: Place, points = 12): Place[] =>
  Array.from({ length: points + 1 }, (_, i) => {
    const t = i / points;
    const pull = (u: number) => u * u * (3 - 2 * u);
    const p = t < 0.5 ? pull(t * 2) / 2 : 0.5 + pull(t * 2 - 1) / 2;
    return { x: (from.x - to.x) * (1 - p) + 4 * Math.sin(t * Math.PI * 2) + 0, y: (from.y - to.y) * (1 - p) + 0 };
  }).map((p, i, all) => (i === 0 ? { x: from.x - to.x, y: from.y - to.y } : i === all.length - 1 ? { x: 0, y: 0 } : p));

export const scene: PaperScene = {
  theme: 'ladder_to_the_moon',
  direction: 'up',
  layout,
  cover: () => ({ x: 42, y: -30, side: 1 }),
  tag: () => ({ x: 30, y: 36, side: 1 }),
  sky: { pic: 'sky', span: 2 },
  layers: [
    { factor: 0.06, air: true, repeat: { pic: 'stars', width: 420, period: 520 } },
    { factor: 0.2, pieces: () => [{ pic: 'earth', x: 131, at: 1, v: 0.21 }] },
    // The moon, still far away; on a short journey the near one is already in view.
    { factor: 0.8, pieces: (steps) => (steps >= 8 ? [{ pic: 'far-moon', x: 135, top: -837 }] : []) },
    {
      // Behind the dusk at the start; it comes out from behind it on the way up.
      factor: 0.5,
      pieces: () => [
        { pic: 'night-1', top: -646, tile: 'x', fill: { token: '--paper-ladder-night-1', h: 40 } },
        { pic: 'night-2', top: -566, tile: 'x', fill: { token: '--paper-ladder-night-2', h: 40 } },
        { pic: 'night-3', top: -490, tile: 'x', fill: { token: '--paper-ladder-night-3', h: 200 } },
      ],
    },
    {
      factor: 0.9,
      pieces: (steps) => [
        { pic: 'clouds-pink', top: -538, tile: 'x' },
        ...(steps >= 20 ? [0.24, 0.32, 0.4] : [0.4]).map((share, i) => ({ pic: 'clouds-white', x: i * 290, at: shareAt(layout(steps), share * steps), v: 0.55, tile: 'x' as const })),
      ],
    },
  ],
  wide: [{ pic: 'wide-night', h: 300, most: 0.36 }],
  passers,
  traveller: {
    art: [
      { pic: 'waving', x: 0, y: -110, when: ['start', 'finish'] },
      { pic: 'climbing', x: 0, y: -110, when: ['way'] },
      { pic: 'glint', x: -8, y: -93, front: true },
    ],
    badge: { x: 0, y: -77, size: 34 },
    box: { x: -45, y: -112, w: 90, h: 118 },
    path: climb,
    moving: 0.9,
    turns: true,
    height: 110,
    least: 0.66,
    grown: 1.22,
    emoji: '🧑‍🚀',
  },
  payoff: {
    after: 100,
    ms: 1050,
    path: climb,
    change: 1100,
    // Up on top, it plants its flag.
    stay: ({ steps, disc }) => [{ pic: 'flag', x: 29, y: disc(steps).y - TOP - 102, after: 1150, ms: 420, from: { x: -14, y: -58 }, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }],
  },
  view: { last: 0.616, lastY: ({ steps, disc }) => disc(steps).y, clear: 200 },
  stars: { half: 130 },
  top: { start: '--paper-ladder-start', finish: '--paper-ladder-top', wide: '--paper-ladder-top' },
  colours: { sky: '--paper-ladder-sky', ground: '--paper-ladder-ground', track: '--paper-ladder-track' },
  dim: '--paper-dim-deep',
  needed: ['rails', 'climbing'],
  later: ['wide-night', 'flag'],
  unfinished: ['rung-unread'],
};
