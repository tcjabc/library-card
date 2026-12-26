import { PAYOFF_MS } from '../../../../journeys/finale';
import { CLOSE, hopPath, sideOf, STEP, type FinishPiece, type Layout, type PaperScene, type Passer } from '../../../../journeys/paperScene';

/** Redwood Tree in cut paper: as many identical stretches of trunk as the journey has books, each with one branch, from the forest floor up. */

/** From the top of the page to the crown (room for the bar), and the ground's height. */
const TOP_ROOM = 90;
const GROUND = 196;
/** Where the first branch's perch is above the ground line, less half a step. */
const PERCH_LIFT = 14;
/** From the top branch's perch up to the crown picture's top, and the squirrel's feet on the crown, below it. */
const CROWN_RISE = 426;
const CROWN_PERCH = 40;

function layout(steps: number): Layout {
  const height = TOP_ROOM + CROWN_RISE + PERCH_LIFT + (steps - 0.5) * STEP + GROUND;
  const ground = height - GROUND;
  const perch = (step: number) => ground - (step - 0.5) * STEP - PERCH_LIFT;
  const crown = perch(steps) - CROWN_RISE;
  return {
    steps,
    height,
    disc: (step) => ({ x: 0, y: perch(step) + 4 }),
    rest: (step) => (step <= 0 ? { x: 104, y: ground + 128, side: 1 } : { x: sideOf(step) * 106, y: perch(step) + 17, side: sideOf(step) }),
    start: { x: 0, y: ground + 26 },
    end: { x: 0, y: crown + 200 },
    under: [],
    over: [
      { pic: 'trunk', y: crown + 320, h: ground + 40 - crown - 320, tile: 'y' },
      { pic: 'crown', y: crown },
      { pic: 'floor-back', y: ground - 90, tile: 'x' },
      { pic: 'roots', y: ground - 90 },
      { pic: 'floor-front', y: ground - 90, tile: 'x' },
    ],
    step: (step, read) => {
      const right = sideOf(step) > 0;
      return [{ pic: `branch-${right ? 'right' : 'left'}${read ? '' : '-pale'}`, x: right ? 156 : -156, y: perch(step) - 118 }];
    },
    plain: { track: { y: perch(steps), h: ground - perch(steps), without: 'trunk' }, ground: { y: ground, without: 'floor-front' } },
    finish: { x: 0, y: crown + CROWN_PERCH },
    zoom: { top: TOP_ROOM, above: 134 },
  };
}

/** Everything that passes in front of a tree this tall: a butterfly every four books or so, close leaves every seven. */
function passers({ steps, disc }: Layout): Passer[] {
  const list: Passer[] = [];
  const every = (books: number, first: number, add: (at: number, i: number) => void) => {
    for (let i = 0, step = first; step <= Math.max(steps, first); step += books, i++) add(disc(Math.min(step, steps)).y - 364, i);
  };
  every(3.7, 1.4, (at, i) => {
    const blue = i % 2 === 1;
    const size = blue ? 64 : 80;
    list.push({ pic: blue ? 'butterfly-blue' : 'butterfly-orange', w: size, h: size, at, factor: 1.18, side: blue ? -1 : 1, idle: 'flutter' });
  });
  every(6.5, 2.6, (at, i) => {
    const right = i % 2 === 1;
    // They hang from an edge, mostly off it: they never cover the traveller.
    list.push({ pic: right ? 'close-right' : 'close-left', w: 340, h: 340, at, factor: CLOSE, side: right ? 1 : -1, edge: 20 });
  });
  return list;
}

const LEAP_AFTER_MS = 200;
const LEAP_MS = 850;
const BURST = 8;
const BURST_AFTER_MS = LEAP_AFTER_MS + LEAP_MS - 60;
const BURST_MS = PAYOFF_MS - BURST_AFTER_MS - 140;

/** The butterflies that burst out round the squirrel as it lands: a fan over the crown, within the view. */
function burst(width: number, feet: number): FinishPiece[] {
  const across = Math.min(width / 2 - 48, 300);
  // Lower on a short view, so they stay in it.
  const up = Math.min(230, Math.max(90, feet - 40));
  return Array.from({ length: BURST }, (_, i) => {
    const angle = Math.PI * (-0.08 + (1.16 * i) / (BURST - 1));
    const far = i % 2 ? 0.8 : 1;
    const blue = i % 2 === 1;
    const size = blue ? 64 : 80;
    const x = -Math.cos(angle) * across * far;
    const y = -40 - Math.sin(angle) * up * far;
    return { pic: blue ? 'butterfly-blue' : 'butterfly-orange', w: size, h: size, x, y, from: { x: -x, y: -60 - y, scale: 0.2 }, after: BURST_AFTER_MS + (i % 4) * 45, ms: BURST_MS - 135, idle: 'flutter' };
  });
}

export const scene: PaperScene = {
  theme: 'redwood_tree',
  direction: 'up',
  layout,
  cover: (step) => ({ x: 42, y: -30, side: sideOf(step) > 0 ? -1 : 1 }),
  tag: (step) => ({ x: 34, y: 30, side: sideOf(step) }),
  sky: { pic: 'sky', span: 1 },
  layers: [
    {
      factor: 0.06,
      air: true,
      pieces: () => [
        { pic: 'sun', x: 155, top: 40 },
        { pic: 'cloud-big', x: -90, top: 90 },
        { pic: 'cloud-small', x: 140, top: 250 },
      ],
    },
    { factor: 0.3, repeat: { pic: 'forest-far', width: 800, period: 640 } },
    { factor: 0.45, repeat: { pic: 'forest-near', width: 800, period: 640 } },
    { factor: 0.45, pieces: () => [{ pic: 'far-ground', top: -340, tile: 'x', fill: { token: '--paper-redwood-hill', h: 161 } }] },
  ],
  wide: [{ pic: 'wide-forest', h: 620, most: 0.82 }],
  passers,
  traveller: {
    art: [{ pic: 'squirrel', x: 0, y: -134 }],
    badge: { x: 34, y: -40, size: 40, font: 20 },
    box: { x: -82, y: -134, w: 164, h: 164 },
    path: hopPath,
    moving: 0.82,
    turns: true,
    idle: 'breathe',
    height: 134,
    least: 0.42,
    emoji: '🐿️',
  },
  payoff: { after: LEAP_AFTER_MS, ms: LEAP_MS, easing: 'cubic-bezier(0.35, 0, 0.45, 1)', path: hopPath, burst },
  view: { last: 0.8, lastY: ({ steps, disc }) => disc(steps).y - 4, clear: 170 },
  stars: { half: 230 },
  top: { start: '--paper-redwood-top', finish: '--paper-redwood-top', wide: '--paper-redwood-top' },
  colours: { sky: '--paper-redwood-sky', ground: '--paper-redwood-hill', track: '--paper-redwood-track' },
  numbers: { read: 'step-read', unread: 'step-unread' },
  needed: ['trunk', 'crown'],
  later: ['wide-forest'],
  unfinished: ['branch-left-pale', 'branch-right-pale', 'step-unread'],
};
