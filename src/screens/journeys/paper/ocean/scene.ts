import { CLOSE, gapFor, glidePath, type Layout, type PaperScene, type Passer } from '../../../../journeys/paperScene';
import { chainStep, every, shareAt, whenAt } from '../sceneParts';

/** Ocean Deep in cut paper: down an anchor's chain, a link a book, past the kelp shelf and into the trench, to the treasure on the sea floor. */

/** From the top of the world to the first link, and from the last link to the world's foot. */
const ABOVE = 404;
const BELOW = 510;
/** Where the sea begins. */
const SURFACE = 268;
/** The submersible's middle, left of the chain; its place is its skids' underside, this far below its link. */
const BESIDE = -119;
const SKIDS = 52;
/** The open water ends here, and the shelf and the trench begin (a share of the books: book 4 of 15). */
const OPEN = 4 / 15;

function layout(steps: number): Layout {
  const gap = gapFor(steps);
  const disc = (step: number) => ({ x: 0, y: ABOVE + (step - 1) * gap });
  const last = disc(steps).y;
  const height = last + BELOW;
  return {
    steps,
    height,
    disc,
    rest: (step) => ({ x: BESIDE, y: (step <= 0 ? ABOVE + 28 : disc(step).y) + SKIDS, side: 1 }),
    start: { x: 0, y: ABOVE - 104 },
    end: null,
    under: [
      { pic: 'air', y: SURFACE + 12 - 1180, stretch: true },
      { pic: 'sun', x: -111, y: 26 },
      { pic: 'clouds', y: 0, tile: 'x' },
      { pic: 'rays', y: SURFACE, tile: 'x' },
      { pic: 'swell-back', y: 228, tile: 'x' },
      { pic: 'vessel', x: 17, y: 92 },
      { pic: 'seabed-back', y: last + 118, tile: 'x' },
      { pic: 'chain-read', y: last + 26, h: 44, tile: 'y' },
      { pic: 'anchor', x: -8, y: last + 46 },
    ],
    over: [
      { pic: 'swell-front', y: SURFACE - 16, tile: 'x' },
      { pic: 'seabed', y: last + 340, tile: 'x' },
      { pic: 'chest', x: 103, y: last + 328 },
    ],
    // Up to the link above; the first one's go up to the vessel.
    step: (step, read) => chainStep({ steps, disc }, step, read, { tail: step === 1 ? ABOVE - SURFACE + 48 : gap, above: true, unread: step / steps > OPEN + 0.06 ? 'deep' : 'unread' }),
    plain: { track: { y: SURFACE, h: last - SURFACE + 40, without: 'link-read' }, ground: { y: last + 366, without: 'seabed' } },
    finish: { x: -110, y: last + 413 },
    zoom: { top: 0, above: 0 },
  };
}

const JELLIES = ['jelly-pink', 'jelly-aqua', 'jelly-lilac'] as const;
const passers = (at: Layout): Passer[] => {
  const { steps } = at;
  const all: (Passer | false)[] = [
    { pic: 'fish-orange', w: 110, h: 76, at: whenAt(at, 0.5) + 210, factor: 1.12, side: 1, x: -150, drift: 14, idle: 'bob' },
    { pic: 'dolphins', w: 150, h: 110, at: whenAt(at, 0.5) + 60, factor: 1.2, side: -1, x: 140, drift: 24, idle: 'bob' },
    // A short dive has no room for them all.
    steps >= 12 && { pic: 'fish-gold', w: 110, h: 76, at: whenAt(at, steps * 0.24), factor: 1.15, side: -1, x: 140, drift: 18, flip: true, idle: 'bob' },
    { pic: 'turtle', w: 92, h: 74, at: whenAt(at, steps * 0.38), factor: 1.2, side: -1, x: 142, drift: 26, idle: 'bob' },
    ...every(at, steps >= 12 ? 2.6 : 4, 1, (y, i): Passer => ({ pic: JELLIES[i % 3], w: 176, h: 176, at: y, factor: 1.15, side: i % 3 === 1 ? -1 : 1, x: i % 3 === 1 ? -152 : 150, drift: 10, idle: 'bob' }), [0.54, 0.97]),
    ...every(at, 9, 2, (y): Passer => ({ pic: 'squid', w: 180, h: 140, at: y, factor: 1.25, side: 1, x: -130, drift: 26, idle: 'bob' }), [0.8, 0.96]),
    // Close and blurred: a shoal in the open water, later the trench's own rock.
    steps >= 12 && { pic: 'close-fish', w: 420, h: 260, at: whenAt(at, steps * 0.2), factor: CLOSE, side: 1, edge: -40 },
    ...every(at, 8, 2, (y, i): Passer => ({ pic: 'close-rock', w: 220, h: 400, at: y, factor: CLOSE, side: i % 2 ? 1 : -1, edge: 0, flip: i % 2 === 1 }), [0.6, 0.9]),
  ];
  return all.filter((p) => p !== false);
};

export const scene: PaperScene = {
  theme: 'ocean_deep',
  direction: 'down',
  layout,
  cover: () => ({ x: 42, y: -30, side: 1 }),
  tag: () => ({ x: 38, y: 36, side: 1 }),
  sky: { pic: 'sky', span: 3 },
  layers: [
    {
      factor: 0.35,
      pieces: (steps) => {
        const at = shareAt(layout(steps), steps * OPEN);
        return [
          { pic: 'far-wall', edge: -1, tile: 'y', at, v: 0.85, on: { cap: 'far-cap' } },
          { pic: 'far-wall', edge: 1, flip: true, tile: 'y', at, v: 0.98, on: { cap: 'far-cap' } },
        ];
      },
    },
    {
      factor: 0.9,
      pieces: (steps) => {
        const here = layout(steps);
        const below = steps * OPEN + 0.9;
        return [
          { pic: 'near-wall', edge: 1, flip: true, tile: 'y', at: shareAt(here, steps * OPEN), v: 0.95, on: { cap: 'near-cap' } },
          { pic: 'near-wall', edge: -1, tile: 'y', at: shareAt(here, below), v: 0.93, on: { cap: 'near-cap' } },
          { pic: 'shelf', edge: -1, at: shareAt(here, below), v: 0.69 },
        ];
      },
    },
  ],
  wide: [
    { pic: 'wide-ridge', h: 240, most: 0.3 },
    { pic: 'wide-wall', h: 640, most: 0.72, x: 0 },
    { pic: 'wide-wall', h: 640, most: 0.72, x: 1 },
  ],
  passers,
  traveller: {
    art: [
      { pic: 'cable', x: 0, y: -372, when: ['start'] },
      { pic: 'bubbles', x: -64, y: -146, when: ['way', 'finish'] },
      { pic: 'sub', x: 0, y: -124 },
      { pic: 'sub-front', x: 28, y: -74, front: true },
    ],
    badge: { x: 6, y: -54, size: 40 },
    box: { x: -80, y: -130, w: 160, h: 136 },
    path: glidePath,
    moving: 0.92,
    idle: 'bob',
    height: 122,
    least: 0.55,
    grown: 1.08,
    emoji: '🐋',
  },
  payoff: {
    after: 150,
    ms: 1200,
    path: glidePath,
    // Down it comes, and its lamp finds the treasure.
    stay: ({ steps, disc }) => [{ pic: 'beam', x: 78, y: disc(steps).y + 258, after: 1300, ms: 600, from: { x: -60, y: -20, scale: 0 }, easing: 'ease-out' }],
  },
  view: { last: 0.42, lastY: ({ steps, disc }) => disc(steps).y, clear: 97 },
  stars: { half: 150, down: 0.16 },
  top: { start: '--paper-ocean-air', finish: '--paper-ocean-deep', wide: '--paper-ocean-air' },
  colours: { sky: '--paper-ocean-sky', ground: '--paper-ocean-ground', track: '--paper-ocean-track' },
  dim: '--paper-dim-deep',
  above: '--paper-ocean-air',
  needed: ['link-read', 'sub'],
  later: ['wide-ridge', 'wide-wall', 'beam'],
  unfinished: ['link-unread', 'link-deep', 'chain-unread', 'chain-deep'],
};
