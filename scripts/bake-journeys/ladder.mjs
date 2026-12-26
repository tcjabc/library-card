/**
 * Ladder to the Moon in cut paper: a ladder up from a front door over the rooftops and the clouds, and the astronaut
 * climbing it to the moon. Sizes are CSS px; where each picture goes is in src/screens/journeys/paper/ladder/scene.ts.
 */
import { bird } from './balloon.mjs';
import { random, sheet } from './paper.mjs';
import { around, ell, glow, place, puff, raw, row, rr, skyPicture } from './parts.mjs';
import { disc, polygon, smooth } from './shapes.mjs';
import { clip, CREAM, line, planet, RED, SHOOTING, starTile, STEEL, TEAL } from './space.mjs';

/* The ladder: its rails 136 apart; x = 12 is the left one. --------------------------------- */

const RAILS = 136;
const PLAIN = 26;
const rails = () => [7, 7 + RAILS].map((x) => sheet(rr(x, -90, 10, 284, 1), ['#edc692', '#c48c55'], { lift: 4.4, across: true, fibre: '.5 .06', grain: 0.22, shadow: 0.3 }));
const rungs = () => around(104, (d) => [0, 1, 2, 3].map((k) => sheet(rr(4, d + 10 + k * PLAIN, RAILS + 4, 6, 2), ['#e0b07a', '#b67c48'], { lift: 3, fibre: '.06 .5', grain: 0.22 })));
/** A book's own rung, thicker, its number's disc at (125, 28). */
const RUNGS = { unread: ['#e3e2ea', '#bcbccd'], red: RED, orange: ['#f0ad45', '#d98a2c'], green: ['#6fae62', '#4b8b4b'], blue: ['#4f9fc8', '#357aa6'], purple: ['#a868a8', '#83488a'] };
const rung = (name) => {
  const read = name !== 'unread';
  return {
    width: 172,
    height: 60,
    draw: () => [
      sheet(rr(6, 21, RAILS + 24, 14, 6), RUNGS[name], { lift: 4 }),
      sheet([disc(18, 28, 2.6), disc(18 + RAILS, 28, 2.6)], read ? '#ffe7b0' : '#f7f6fb', { lift: 0.8 }),
      sheet(disc(125, 28, 23), read ? '#c98a4e' : '#dfe3d2', { lift: 3 }),
      sheet(disc(125, 28, 19), read ? ['#fff6df', '#f1dfb8'] : ['#f3f1e4', '#dfe3d2'], { lift: 1.2 }),
    ],
  };
};

/* The astronaut, feet at (0, 0), 118 tall; the helmet's middle is at (0, -84). ----------------- */

function astronaut(climbing) {
  const SUIT = ['#ffffff', '#d5dbe6'];
  const ORANGE = ['#f59a45', '#dc7430'];
  const limb = (d, w) =>
    raw(
      `<path d="${d}" transform="translate(1.4 3)" stroke="#1d2b22" stroke-opacity=".34" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="#aab4c6" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" transform="translate(-.5 -.8)" stroke="#f7f8fc" stroke-width="${w - 2}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  const legs = climbing ? [limb('M-9 -36L-13 -20L-12 -7', 14), limb('M9 -38L17 -42L15 -33', 14)] : [limb('M-8 -36L-10 -8', 14), limb('M8 -36L10 -8', 14)];
  const boots = climbing ? [rr(-22, -11, 19, 12, 5), rr(6, -37, 19, 12, 5)] : [rr(-21, -11, 19, 12, 5), rr(2, -11, 19, 12, 5)];
  const arms = climbing ? [limb('M-18 -58L-29 -74L-27 -98', 11.5), limb('M18 -58L30 -62L29 -76', 11.5)] : [limb('M-18 -58L-31 -70L-35 -90', 11.5), limb('M18 -58L27 -46L25 -36', 11.5)];
  const gloves = climbing ? [disc(-27, -103, 7.6), disc(29, -80, 7.6)] : [disc(-35, -95, 7.6), disc(25, -31, 7.6)];
  return [
    sheet(rr(-24, -70, 48, 36, 9), ['#9fb0c4', '#73859c'], { lift: 4 }),
    ...legs,
    sheet(boots, ORANGE, { lift: 2.6 }),
    sheet('M-19 -64C-22 -48 -20 -36 -17 -29C-6 -25 6 -25 17 -29C20 -36 22 -48 19 -64C8 -70 -8 -70 -19 -64Z', SUIT, { lift: 3.4 }),
    sheet('M-19.6 -40L19.6 -40L18.4 -33L-18.4 -33Z', ORANGE, { lift: 1.2 }),
    sheet(rr(-9, -56, 18, 12, 3), ['#e6eaf2', '#bcc5d4'], { lift: 1.4 }),
    sheet(disc(-4, -50, 2.2), RED, { lift: 0.5 }),
    sheet(disc(3, -50, 2.2), '#6fae62', { lift: 0.5 }),
    ...arms,
    sheet(gloves, ORANGE, { lift: 2.6 }),
    sheet(disc(0, -84, 26), SUIT, { lift: 4 }),
    sheet([rr(-29, -91, 7, 14, 3), rr(22, -91, 7, 14, 3)], ORANGE, { lift: 2 }),
    sheet(disc(0, -84, 21), ['#3a5684', '#263a63'], { lift: 1.4 }),
  ];
}

/* The town: x = 450 is under the numbers. ---------------------------------------------------------- */

const TOWN = 900;
const house = (x, y, w, h, wall, roof, windows = []) => [
  sheet(rr(x, y - h, w, h + 30, 2), wall, { lift: 5 }),
  sheet(polygon([[x - 9, y - h + 3], [x + w / 2, y - h - w * 0.46], [x + w + 9, y - h + 3]]), roof, { lift: 4 }),
  ...(windows.length
    ? [
        sheet(windows.map(([a, b]) => rr(x + a, y - h + b, 15, 18, 3)), ['#ffe9a0', '#ffc957'], { lift: 1.2 }),
        line(windows.map(([a, b]) => `M${x + a + 7.5} ${y - h + b}L${x + a + 7.5} ${y - h + b + 18}M${x + a} ${y - h + b + 9}L${x + a + 15} ${y - h + b + 9}`).join(''), '#7a5230', 1.5, 0.8),
      ]
    : []),
];
/** From 540 down the still. */
function town() {
  const PURPLE = [['#9a6a9c', '#7d5388'], ['#6d4a80', '#5a3b70']];
  const far = [[225, 40, 120], [275, 34, 92], [330, 50, 104], [392, 40, 78], [485, 44, 108], [535, 34, 140], [575, 56, 96], [645, 44, 126], [700, 52, 88], [762, 36, 132], [806, 56, 100], [40, 44, 110], [94, 54, 90], [158, 38, 130]];
  return [
    ...far.flatMap(([x, w, h]) => house(x, 150, w, h, ...PURPLE, [[w / 2 - 7, 16]])),
    row(TOWN, 146, 90, 18, 240, 3, ['#5f7f78', '#48665f'], { lift: 5 }),
    ...[[497, 174, 54, 86], [70, 176, 56, 80]].flatMap(([x, y, w, h]) => house(x, y, w, h, ['#7fa7b8', '#5c8498'], ['#4a5f86', '#37486c'], [[8, 20], [31, 20], [8, 52]])),
    ...[[561, 178, 70, 72], [736, 176, 66, 78]].flatMap(([x, y, w, h]) => house(x, y, w, h, ['#e0a06a', '#bd7c4c'], ['#8f4a4a', '#6f3638'], [[12, 18], [40, 18], [12, 46]])),
    ...[[655, 176, 58, 92]].flatMap(([x, y, w, h]) => house(x, y, w, h, ['#c99ab0', '#a5748f'], ['#6a4a78', '#523760'], [[8, 20], [33, 20], [33, 54]])),
  ];
}
const green = () => [row(TOWN, 26, 90, 8, 200, 5, ['#5f9660', '#467a4d'], { lift: 6 })];
/** The reader's own house, its door's middle at (71, 200). */
const home = () => [
  place(
    [
      sheet(rr(60, 540, 18, 50, 2), ['#a5553f', '#7f3e30'], { lift: 4 }),
      sheet(rr(56, 536, 26, 8, 2), ['#c56a50', '#96493a'], { lift: 2.4 }),
      puff(76, 508, 11, 31, ['#f1dbe4', '#d3b3cb'], 3),
      puff(90, 482, 15, 33, ['#f1dbe4', '#d3b3cb'], 3),
      ...house(-26, 722, 128, 118, ['#fbe6c2', '#dfbf90'], ['#c8553f', '#a03f33'], [[34, 18], [78, 18], [82, 58]]),
      sheet('M4 724L4 678C4 654 42 654 42 678L42 724Z', ['#8d5a38', '#6b4028'], { lift: 3 }),
      sheet('M9 724L9 680C9 662 37 662 37 680L37 724Z', TEAL, { lift: 2 }),
      sheet(disc(31, 698, 2.4), '#ffe7a8', { lift: 0.6 }),
      sheet(disc(23, 676, 5), ['#ffe9a0', '#ffc957'], { lift: 0.8 }),
      sheet(rr(-2, 718, 50, 8, 2), ['#b9b4a4', '#8a8577'], { lift: 3 }),
    ],
    48,
    -456,
  ),
];
const path = () => [place([sheet('M-2 726L48 726C76 756 116 790 134 850L-50 850C-30 806 -8 762 -2 726Z', ['#e3cda2', '#bfa273'], { lift: 2 })], 58, -716)];
function garden() {
  const rnd = random(6);
  const flowers = Array.from({ length: 34 }, (_, i) => {
    const x = 14 + i * 26 + rnd() * 10;
    const y = 30 + rnd() * 40;
    return [
      sheet([0, 1, 2, 3, 4].map((k) => disc(x + Math.cos(k * 1.257) * 3.4, y + Math.sin(k * 1.257) * 3.4, 2.6)), ['#ffb0a0', '#ffe08a', '#fff6e0', '#cfa8ec'][i % 4], { lift: 1.4 }),
      sheet(disc(x, y, 1.8), '#e2963a', { lift: 0.4 }),
    ];
  });
  return [row(TOWN, 26, 100, 16, 110, 1, ['#3f7a48', '#2c5d3a'], { lift: 6 }), ...flowers.flat()];
}

/* The sky ------------------------------------------------------------------------------------------------ */

const AIR = 660;
const band = (step, height, colour, seed, tall = 100) => ({ width: AIR, height: tall, tile: 'x', backdrop: true, draw: () => [row(AIR, 66, step, height, tall + 20, seed, colour, { lift: 6, grain: 0.05 })] });
const CLOUDS = 780;
const cloudStrip = (list, paper) => () => list.map(([x, y, s, seed]) => puff(x, y, s, seed, paper, 5));
function station() {
  const panel = (a, b) =>
    sheet(rr(a, b, 52, 22, 2), ['#e0a04c', '#b8752c'], { lift: 3, ink: { d: `M${a + 13} ${b + 1}L${a + 13} ${b + 21}M${a + 26} ${b + 1}L${a + 26} ${b + 21}M${a + 39} ${b + 1}L${a + 39} ${b + 21}M${a + 1} ${b + 11}L${a + 51} ${b + 11}`, colour: '#5a3512', width: 1.2, opacity: 0.55 } });
  return [
    place(
      [
        sheet(rr(-74, -4, 148, 7, 2), STEEL, { lift: 2 }),
        ...[[-86, -30], [-86, 8], [34, -30], [34, 8]].map(([a, b]) => panel(a, b)),
        sheet(rr(-22, -34, 44, 20, 9), CREAM, { lift: 4 }),
        sheet(rr(-22, 14, 44, 20, 9), CREAM, { lift: 4 }),
        sheet(rr(-14, -46, 28, 92, 12), STEEL, { lift: 5 }),
        sheet([rr(-14, -20, 28, 6, 1), rr(-14, 14, 28, 6, 1)], RED, { lift: 1.2 }),
        sheet([disc(0, -30, 5), disc(0, 0, 6), disc(0, 30, 5)], ['#fff0a8', '#ffcf5e'], { lift: 1.2 }),
      ],
      66,
      46,
      0.68,
      1,
      -10,
    ),
  ];
}

/* The moon: its top at (260, 20) here, 240 to its middle. ---------------------------------------------- */

const R = 240;
const CX = 260;
const CY = 260;
const CRATER = ['#c9ae76', '#e6d09c'];
const crater = (x, y, rx, ry) => [sheet(ell(CX + x, CY + y, rx, ry), ['#fff6d8', '#e4cd96'], { lift: 1.6 }), sheet(ell(CX + x, CY + y + 1, rx * 0.8, ry * 0.74), CRATER, { lift: 0.6, shadow: 0, rim: 0.1, shade: 0.5 })];
const moon = () => [
  sheet(disc(CX, CY, R), ['#fff4d2', '#f0dca8', '#d8bd84'], { lift: 9 }),
  clip('moon', disc(CX, CY, R), [[-114, -104, 30, 17], [118, -140, 24, 13], [124, -42, 38, 24], [-126, 14, 40, 26], [-88, -166, 13, 7], [84, -196, 12, 6], [88, 60, 30, 18], [-14, 64, 18, 11], [-60, 132, 34, 20], [60, 150, 24, 14]].flatMap((c) => crater(...c))),
];
/** How far the moon's edge is below its top, `x` right of its middle. */
const drop = (x) => R - Math.sqrt(R * R - x * x);
/** The ladder's two hooks: x = 110 is between the rails, y = 34 the moon's top; the rails are 80 left and 56 right of the moon's middle. */
function hooks(front) {
  const one = (x, from, side) => {
    const top = 34 + drop(from);
    const d = front ? `M${x} ${top + 22}L${x} ${top - 6}` : `M${x} ${top + 16}L${x} ${top - 6}C${x} ${top - 26} ${x + 26 * side} ${top - 26} ${x + 26 * side} ${top - 4}L${x + 26 * side} ${top + 22}`;
    return raw(`<path d="${d}" fill="none" stroke="#a8702a" stroke-width="10" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#f3cd77" stroke-width="7" stroke-linecap="round"/>`);
  };
  return [one(110 - RAILS / 2, -80, -1), one(110 + RAILS / 2, 56, 1)];
}
/** The flag, its pole's foot at (12, 106). */
const flag = () => [
  sheet(rr(9.5, 10, 5, 98, 2), STEEL, { lift: 3 }),
  sheet('M14 12C32 2 48 22 72 12L72 52C48 62 32 42 14 52Z', TEAL, { lift: 4 }),
  place(
    [
      sheet(['M0 -8C-6 -13 -14 -13 -19 -10L-19 9C-14 6 -6 6 0 11Z', 'M0 -8C6 -13 14 -13 19 -10L19 9C14 6 6 6 0 11Z'], ['#fffaf0', '#ead9b8'], { lift: 1.8 }),
      line('M0 -7L0 10M-14 -5C-10 -6 -7 -5 -4 -3M-14 0C-10 -1 -7 0 -4 2M14 -5C10 -6 7 -5 4 -3M14 0C10 -1 7 0 4 2', '#8a7a66', 1.3, 0.7),
    ],
    43,
    32,
    0.92,
    1,
    -3,
  ),
  sheet(ell(12, 107, 10, 4), ['#fff6d8', '#dcc48c'], { lift: 1.6 }),
];
/** Home, far away, with its own light round it. */
const earth = () => [
  glow('air', 90, 90, 86, '#9fdcff', 0.5),
  ...planet('earth', 90, 90, 46, ['#6fb9e6', '#3a7fc0']),
  clip('land', disc(90, 90, 46), [
    sheet([smooth([[56, 64], [76, 54], [94, 62], [90, 80], [72, 90], [58, 80]]), smooth([[96, 98], [116, 88], [132, 100], [120, 118], [100, 116]]), smooth([[64, 114], [78, 108], [86, 120], [74, 130]])], ['#8ccf7c', '#5aa65c'], { lift: 1.6 }),
    sheet([rr(60, 88, 34, 6, 3), rr(92, 72, 34, 6, 3)], '#ffffff', { lift: 1.4, shadow: 0.2 }),
  ]),
];

const WIDE = 1000;
export const PICTURES = {
  // Two views tall: the night over the town, and the dark round the moon.
  sky: skyPicture(1000, [[0, '#141539'], [0.4, '#262560'], [0.6, '#1a1b4a'], [1, '#232461']]),
  stars: { width: 420, height: 520, tile: 'xy', draw: () => starTile(420, 520, 18, 23) },
  'far-moon': { width: 170, height: 170, draw: () => [glow('light', 85, 85, 82, '#fff0b8', 0.5), sheet(disc(85, 85, 34), ['#fff4cf', '#ecd59a'], { lift: 4 }), sheet([disc(75, 77, 6), disc(95, 91, 8), disc(81, 101, 4)], ['#d9bf84', '#ecd8a4'], { lift: 0.6, shadow: 0, rim: 0.2, shade: 0.4 })] },
  earth: { width: 180, height: 180, draw: earth },
  'night-1': band(132, 40, '#333985', 4),
  'night-2': band(110, 36, '#4d63b0', 7),
  'night-3': { ...band(132, 34, ['#7fa4d2', '#a9c8e2'], 2, 360) },
  'dusk-1': band(132, 44, '#4a3f8a', 3),
  'dusk-2': band(110, 40, '#8a5a9e', 6),
  'dusk-3': band(110, 36, '#d98592', 2),
  'dusk-4': { ...band(110, 30, ['#f7c08a', '#f9d7a0'], 8, 220) },
  'clouds-pink': { width: CLOUDS, height: 190, tile: 'x', backdrop: true, draw: cloudStrip([[229, 44, 36, 4], [541, 140, 40, 8], [40, 150, 30, 5], [690, 50, 28, 11]], ['#f6d6de', '#cf9fbf']) },
  'clouds-white': { width: CLOUDS, height: 200, tile: 'x', backdrop: true, draw: cloudStrip([[541, 130, 64, 3], [231, 150, 60, 5], [235, 40, 38, 9], [60, 60, 40, 12], [684, 60, 46, 15], [90, 160, 50, 18]], ['#ffffff', '#dfe6f4']) },
  town: { width: TOWN, height: 260, tile: 'x', backdrop: true, draw: town },
  green: { width: TOWN, height: 170, tile: 'x', backdrop: true, draw: green },
  home: { width: 170, height: 278, draw: home },
  path: { width: 200, height: 130, backdrop: true, draw: path },
  garden: { width: TOWN, height: 90, tile: 'x', backdrop: true, draw: garden },
  rails: { width: RAILS + 24, height: 104, tile: 'y', draw: rails },
  rungs: { width: RAILS + 24, height: 104, tile: 'y', draw: rungs },
  ...Object.fromEntries(Object.keys(RUNGS).map((name) => [`rung-${name}`, rung(name)])),
  hooks: { width: 220, height: 80, draw: () => hooks(false) },
  'hooks-front': { width: 220, height: 80, draw: () => hooks(true) },
  moon: { width: 520, height: 520, draw: moon },
  'moon-glow': { width: 640, height: 640, soft: true, draw: () => [glow('halo', 320, 320, 316, '#fff0b8', 0.62)] },
  flag: { width: 84, height: 118, draw: flag },
  climbing: { width: 90, height: 118, draw: () => [place(astronaut(true), 45, 110, 0.92)] },
  waving: { width: 90, height: 118, draw: () => [place(astronaut(false), 45, 110, 0.92)] },
  glint: { width: 20, height: 14, draw: () => [place([sheet(ell(0, 0, 5.4, 2.8), '#fff', { lift: 0.3, shadow: 0, rim: 0 })], 10, 6, 0.92)] },
  birds: { width: 80, height: 60, draw: () => [bird(26, 24, 0.34, -1), bird(56, 48, 0.24, -1)] },
  station: { width: 134, height: 98, draw: station },
  ...SHOOTING,
  'close-cloud': { width: 340, height: 230, blur: 8, soft: true, draw: () => [puff(170, 130, 126, 47, ['#ffffff', '#e8edf8'], 2)] },
  'wide-night': { width: WIDE, height: 320, tile: 'x', backdrop: true, draw: () => [row(WIDE, 46, 200, 44, 400, 4, '#333985', { lift: 5, grain: 0.05 }), row(WIDE, 120, 125, 36, 400, 7, '#4d63b0', { lift: 5, grain: 0.05 })] },
};
