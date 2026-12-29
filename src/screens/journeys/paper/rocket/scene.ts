import { CLOSE, gapFor, glidePath, type Layout, type PaperScene, type Passer, type Place } from '../../../../journeys/paperScene';
import { chainStep, every, shareAt, whenAt } from '../sceneParts';

/** Rocket Through Space in cut paper: up a chain from the launchpad, out of the air, past the moon and the asteroid belt, to land on a new planet. */

/** From the top of the world to the last link, and from the first link to the world's foot. */
const ABOVE = 500;
const BELOW = 278;
/** The rocket's middle, left of the chain; its place is its fins' feet, this far below its window (which is level with its link). */
const BESIDE = -121;
const FEET = 84;
/** The new planet's top edge, above the last link, and how far down to its middle. */
const TOP = 126;
const RADIUS = 240;
/** The air ends about here (a share of the books: book 5 of 15). */
const AIR = 0.35;

/** A book's stretch: at 3 books no wider than this, or a short view's pan would leave the rocket behind. */
const apart = (steps: number): number => Math.min(200, gapFor(steps));

function layout(steps: number): Layout {
  const gap = apart(steps);
  const disc = (step: number) => ({ x: 0, y: ABOVE + (steps - step) * gap });
  const first = disc(1).y;
  const last = disc(steps).y;
  return {
    steps,
    height: first + BELOW,
    disc,
    rest: (step) => ({ x: BESIDE, y: step <= 0 ? first + 142 : disc(step).y + FEET, side: 1 }),
    // A little left of the chain, clear of the Hop! button above an iPhone's home bar.
    start: { x: -20, y: first + 158 },
    end: { x: 0, y: last - 330 },
    under: [
      { pic: 'world-glow', x: -20, y: last - TOP + RADIUS - 300 },
      { pic: 'world', x: -20, y: last - TOP - 60 },
      { pic: 'site', y: first - 26, tile: 'x' },
      { pic: 'pad', x: -43, y: first + 124 },
      { pic: 'gantry', x: -186, y: first - 118 },
      { pic: 'hook', y: first + 106 },
    ],
    over: [
      { pic: 'clasp', y: last - 74 },
      { pic: 'lawn', y: first + 174, tile: 'x' },
    ],
    // The first link's small ones go down to the hook.
    step: (step, read) => chainStep({ steps, disc }, step, read, { tail: step === 1 ? 140 : gap, unread: 'space' }),
    plain: { track: { y: last, h: first - last + 110, without: 'link-read' }, ground: { y: first + 174, without: 'lawn' } },
    finish: { x: -65, y: last - TOP + 11 },
    zoom: { top: last - TOP + 11, above: 188 },
  };
}

const passers = (at: Layout): Passer[] => {
  return [
    { pic: 'birds', w: 80, h: 60, at: whenAt(at, 0.5) - 155, factor: 1.2, side: 1, x: 100, drift: 20, idle: 'bob' },
    ...every(at, 7, 2, (y, i): Passer => ({ pic: 'satellite', w: 110, h: 86, at: y, factor: 1.15, side: i % 2 ? 1 : -1, x: i % 2 ? 145 : -150, drift: 22 }), [0.42, 0.75]),
    ...every(at, 5, 3, (y, i): Passer => ({ pic: 'ufo', w: 170, h: 166, at: y, factor: 1.2, side: i % 2 ? -1 : 1, x: i % 2 ? -135 : 112, drift: 18, idle: 'bob' }), [0.58, 0.78]),
    ...every(at, 3.6, 2, (y, i): Passer => (i % 2 ? { pic: 'star-cool', w: 96, h: 54, at: y, factor: 1.3, side: 1, x: 130, drift: -40 } : { pic: 'star-warm', w: 120, h: 66, at: y, factor: 1.3, side: -1, x: -140, drift: 40 }), [0.5, 0.97]),
    // Close and blurred: a great asteroid at the view's edge.
    ...every(at, 7, 3, (y, i): Passer => ({ pic: 'close-asteroid', w: 280, h: 240, at: y, factor: CLOSE, side: i % 2 ? 1 : -1, edge: -46 }), [0.46, 0.86]),
  ];
};

/** Past the planet's edge, over it, and down onto its feet. */
const landing = (from: Place, to: Place): Place[] =>
  Array.from({ length: 21 }, (_, i) => {
    const t = i / 20;
    // Across by two thirds of the way; up well over the edge, then slower and slower down.
    const u = Math.min(1, t / 0.68);
    const across = 1 - u * u * (3 - 2 * u);
    const p = Math.min(1, t / 0.6);
    const rise = 1 - p * p * (3 - 2 * p);
    const d = t < 0.6 ? 1 - rise : 1 - ((t - 0.6) / 0.4) ** 1.4;
    return { x: (from.x - to.x) * across + 0, y: (from.y - to.y) * rise - 70 * Math.max(0, d) + 0 };
  });

const POP = { ms: 420, from: { y: 30, scale: 0.2 }, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' };
export const scene: PaperScene = {
  theme: 'rocket_through_space',
  direction: 'up',
  layout,
  cover: () => ({ x: 42, y: -30, side: 1 }),
  tag: () => ({ x: 38, y: 36, side: 1 }),
  sky: { pic: 'sky', span: 3 },
  layers: [
    { factor: 0.06, air: true, repeat: { pic: 'stars', width: 420, period: 520 } },
    {
      factor: 0.25,
      pieces: () => [
        { pic: 'planet-blue', x: 143, at: 1, v: 0.18 },
        { pic: 'planet-pink', x: -147, at: 1, v: 0.235 },
      ],
    },
    {
      factor: 0.6,
      pieces: (steps) => {
        const here = layout(steps);
        const at = (share: number) => shareAt(here, share * steps);
        // The air's top edge comes by as the rocket passes AIR; its bands are spread out below that, down to the hills.
        const highest = Math.max(540, 422 + 0.6 * ((AIR * steps - 1) * apart(steps) - 202));
        const top = (i: number) => -(314 + ((highest - 314) * (3 - i)) / 3) - 66;
        const fill = Math.ceil((highest - 314) / 3);
        return [
          { pic: 'saturn', x: -187, at: at(0.76), v: 0.43 },
          { pic: 'moon', edge: 1, x: -82, at: at(0.6), v: 0.36 },
          ...[1, 2, 3].map((n) => ({ pic: `air-${n}`, top: top(n - 1), tile: 'x' as const, fill: { token: `--paper-rocket-air-${n}`, h: fill } })),
          { pic: 'air-4', top: top(3) + 16, tile: 'x' as const },
          { pic: 'clouds', top: -590, x: 135, tile: 'x' as const },
        ];
      },
    },
    {
      factor: 0.8,
      pieces: (steps) => {
        const here = layout(steps);
        return [0.7, 0.78].map((share, i) => ({ pic: 'belt', x: i * 390, at: shareAt(here, share * steps), v: 0.34, tile: 'x' as const }));
      },
    },
  ],
  wide: [
    { pic: 'wide-space', h: 380, most: 0.42, up: 0.34 },
    { pic: 'wide-earth', h: 240, most: 0.26, x: 0.5 },
  ],
  passers,
  traveller: {
    art: [
      { pic: 'flame', x: 0, y: -30, when: ['way'], idle: 'flicker' },
      { pic: 'rocket', x: 1, y: -194 },
      { pic: 'rocket-front', x: 0, y: -106, front: true },
      { pic: 'steam', x: -1, y: -20, front: true, when: ['start'] },
    ],
    badge: { x: 0, y: -84, size: 36 },
    box: { x: -70, y: -195, w: 140, h: 196 },
    path: glidePath,
    moving: 0.92,
    height: 188,
    least: 0.5,
    grown: 1.3,
    emoji: '🚀',
  },
  payoff: {
    after: 150,
    ms: 1350,
    path: landing,
    change: 1480,
    stay: ({ steps, disc }) => {
      const { y } = disc(steps);
      return [
        { pic: 'dust', x: -65, y: y - 140, after: 1420, ms: 400, from: { scale: 0.3 }, easing: 'ease-out' },
        // The aliens come up over the edge to say hello.
        { pic: 'alien-green', x: 47, y: y - 176, after: 900, ...POP },
        { pic: 'alien-pink', x: 91, y: y - 152, after: 1150, ...POP },
      ];
    },
  },
  view: { last: 0.68, lastY: ({ steps, disc }) => disc(steps).y, clear: 300 },
  stars: { half: 130 },
  top: { start: '--paper-rocket-start', finish: '--paper-rocket-top', wide: '--paper-rocket-top' },
  colours: { sky: '--paper-rocket-sky', ground: '--paper-rocket-ground', track: '--paper-rocket-track' },
  dim: '--paper-dim-deep',
  needed: ['link-read', 'rocket'],
  later: ['wide-space', 'wide-earth', 'alien-green', 'alien-pink', 'dust'],
  unfinished: ['link-space', 'chain-space', 'steam'],
};
