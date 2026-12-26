/**
 * Skyscraper in cut paper: a window-cleaning cradle goes up a tower whose floors light one by one. Sizes are CSS
 * px; where each picture goes is in src/screens/journeys/paper/skyscraper/scene.ts.
 */
import { PICTURES as LADDER } from './ladder.mjs';
import { random, sheet } from './paper.mjs';
import { around, ell, glow, place, puff, raw, rr, skyPicture } from './parts.mjs';
import { disc, leaf, polygon, smooth } from './shapes.mjs';
import { clip, CREAM, line, RED, starTile, STEEL } from './space.mjs';

const TEAL = ['#4f9f97', '#377c78'];
const LIT = ['#ffe59a', '#ffc650'];
const YELLOW = ['#f7c44f', '#dd9430'];
const IRON = ['#6b7788', '#4d5868'];
const PALE = ['#e9d8b8', '#cdb28a'];
const PERSON = ['#a5693c', '#8a5230'];
const star5 = (x, y, r, turn = 0) =>
  smooth(
    Array.from({ length: 10 }, (_, k) => {
      const far = k % 2 ? r * 0.52 : r;
      return [x + Math.cos(k * 0.6283 - 1.571 + turn) * far, y + Math.sin(k * 0.6283 - 1.571 + turn) * far];
    }),
  );

/* The tower: x = 147 is its middle in every one of its pictures; its walls are 139 either way. ------------- */

const MID = 147;
const WALL = 139;
/** Who's behind a lit window: cut in brown, w x h from (0, 0), standing on y = h. */
const FOLK = [
  (w, h) => [disc(w * 0.5, h - 34, 8), `M${w * 0.5 - 14} ${h}C${w * 0.5 - 14} ${h - 26} ${w * 0.5 + 14} ${h - 26} ${w * 0.5 + 14} ${h}Z`, rr(w * 0.5 - 13, h - 17, 26, 12, 2)],
  (w, h) => [disc(w * 0.42, h - 38, 8), `M${w * 0.42 - 13} ${h}C${w * 0.42 - 13} ${h - 30} ${w * 0.42 + 13} ${h - 30} ${w * 0.42 + 13} ${h}Z`, polygon([[w * 0.42 + 7, h - 22], [w * 0.42 + 22, h - 44], [w * 0.42 + 26, h - 41], [w * 0.42 + 12, h - 15]]), disc(w * 0.42 + 25, h - 45, 3.6)],
  (w, h) => [
    `M${w * 0.3} ${h}C${w * 0.24} ${h - 22} ${w * 0.46} ${h - 24} ${w * 0.52} ${h - 15}C${w * 0.6} ${h - 8} ${w * 0.62} ${h - 4} ${w * 0.62} ${h}Z`,
    disc(w * 0.38, h - 23, 7),
    polygon([[w * 0.38 - 7, h - 26], [w * 0.38 - 6, h - 36], [w * 0.38 - 1, h - 29]]),
    polygon([[w * 0.38 + 1, h - 29], [w * 0.38 + 6, h - 36], [w * 0.38 + 7, h - 26]]),
    `M${w * 0.6} ${h - 1}C${w * 0.84} ${h - 2} ${w * 0.84} ${h - 16} ${w * 0.76} ${h - 20}C${w * 0.92} ${h - 22} ${w * 0.94} ${h} ${w * 0.62} ${h + 3}Z`,
  ],
  (w, h) => [
    polygon([[w * 0.5 - 11, h - 17], [w * 0.5 + 11, h - 17], [w * 0.5 + 8, h + 1], [w * 0.5 - 8, h + 1]]),
    rr(w * 0.5 - 1.5, h - 40, 3, 26, 1),
    ...[[-20, -1], [-20, 1], [-29, -1], [-29, 1], [-38, -1], [-38, 1]].map(([d, q], i) => leaf(w * 0.5, h + d, 15 - (i >> 1) * 2, 8, -1.57 + q * 0.95)),
    leaf(w * 0.5, h - 38, 13, 7, -1.57),
  ],
  (w, h) => [disc(w * 0.32, h - 36, 7), `M${w * 0.32 - 11} ${h}C${w * 0.32 - 11} ${h - 28} ${w * 0.32 + 11} ${h - 28} ${w * 0.32 + 11} ${h}Z`, disc(w * 0.72, h - 24, 6), `M${w * 0.72 - 9} ${h}C${w * 0.72 - 9} ${h - 18} ${w * 0.72 + 9} ${h - 18} ${w * 0.72 + 9} ${h}Z`],
  (w, h) => [rr(w * 0.5 - 1.5, h - 42, 3, 42, 1), polygon([[w * 0.5 - 6, h - 52], [w * 0.5 + 6, h - 52], [w * 0.5 + 13, h - 34], [w * 0.5 - 13, h - 34]]), rr(w * 0.5 - 9, h - 3, 18, 3, 1)],
];
const standing = (who, x, y, w, h) => place([sheet(FOLK[who](w, h), PERSON, { lift: 0.8, shadow: 0.12, rim: 0.2, grain: 0.08 })], x, y);
const WINDOWS = [16, 68, 178, 230];
const [WW, WH] = [48, 66];
/** One floor's windows, its sill and its number's disc at (147, 46). Who's in: one or none a window (see FOLK); unlit, only `on` are lit. */
function floor(who, on, read) {
  const lit = WINDOWS.filter((_, k) => read || on.includes(k));
  const dark = WINDOWS.filter((_, k) => !read && !on.includes(k));
  return [
    sheet(WINDOWS.map((x) => rr(x - 3, 3, WW + 6, WH + 6, 4)), ['#c06a52', '#9c4c40'], { lift: 1.6, shadow: 0.2 }),
    ...(dark.length
      ? [sheet(dark.map((x) => rr(x, 6, WW, WH, 2)), ['#4a5f92', '#34467a'], { lift: 1, shadow: 0.1 }), line(dark.map((x) => `M${x + 8} 32L${x + 24} 14M${x + 13} 38L${x + 32} 16`).join(''), '#8fa6d6', 1.8, 0.5)]
      : []),
    ...(lit.length ? [sheet(lit.map((x) => rr(x, 6, WW, WH, 2)), LIT, { lift: 1, shadow: 0.1 })] : []),
    ...WINDOWS.flatMap((x, k) => (who[k] !== null && lit.includes(x) ? [clip(`pane${k}`, rr(x, 6, WW, WH, 2), [standing(who[k], x, 6, WW, WH)])] : [])),
    line(WINDOWS.map((x) => `M${x + WW / 2} 6L${x + WW / 2} ${6 + WH}M${x} 28L${x + WW} 28`).join(''), '#fff1d2', 2.2),
    sheet(rr(MID - WALL - 4, 84, WALL * 2 + 8, 12, 2), read ? CREAM : ['#ece6da', '#cbc0ae'], { lift: 3.4 }),
    sheet(disc(MID, 46, 23), read ? '#c98a4e' : '#dfe3d2', { lift: 3 }),
    sheet(disc(MID, 46, 19), read ? ['#fff6df', '#f1dfb8'] : ['#f3f1e4', '#dfe3d2'], { lift: 1.2 }),
  ];
}
const FLOORS = [
  [[null, 0, null, 5], []],
  [[5, null, 2, null], [0, 2]],
  [[4, null, null, 3], []],
  [[null, 2, 3, 0], [2]],
  [[0, 1, null, 4], []],
];
const floors = (read) => Object.fromEntries(FLOORS.map(([who, on], i) => [`floor-${i + 1}${read ? '' : '-dark'}`, { width: 300, height: 106, draw: () => floor(who, on, read) }]));

const body = () => [
  sheet(rr(MID - WALL, -90, WALL * 2, 284, 1), '#c06c54', { lift: 10, shadow: 0.42 }),
  sheet(rr(MID - 26, -90, 52, 284, 1), '#dfcba6', { lift: 3 }),
  sheet([rr(MID - 21, -90, 3, 284, 1), rr(MID + 18, -90, 3, 284, 1)], '#c9ad82', { lift: 0.6, shadow: 0 }),
];
function lobby() {
  const X = MID;
  const [top, foot] = [6, 144];
  return [
    sheet(rr(X - WALL - 4, top, WALL * 2 + 8, foot - top, 1), PALE, { lift: 5 }),
    sheet([rr(X - 127, 24, 86, foot - 24, 3), rr(X + 41, 24, 86, foot - 24, 3)], LIT, { lift: 1.4 }),
    clip('glass', rr(X + 41, 24, 86, foot - 24, 3), [standing(3, X + 77, foot - WH - 2, WW, WH), standing(0, X + 37, foot - WH - 2, WW, WH)]),
    line(`M${X - 84} 24L${X - 84} ${foot}M${X - 127} 58L${X - 41} 58M${X + 84} 24L${X + 84} ${foot}M${X + 41} 58L${X + 127} 58`, '#fff1d2', 2.6),
    sheet(`M${X - 33} ${foot}L${X - 33} 74C${X - 33} 46 ${X + 33} 46 ${X + 33} 74L${X + 33} ${foot}Z`, ['#8d5a38', '#6b4028'], { lift: 4 }),
    sheet([`M${X - 27} ${foot}L${X - 27} 76C${X - 27} 56 ${X - 2} 53 ${X - 2} 53L${X - 2} ${foot}Z`, `M${X + 2} ${foot}L${X + 2} 53C${X + 2} 53 ${X + 27} 56 ${X + 27} 76L${X + 27} ${foot}Z`], ['#fff0b8', '#ffd471'], { lift: 1.4 }),
    sheet([rr(X - 8, 96, 3, 18, 1.5), rr(X + 5, 96, 3, 18, 1.5)], ['#c98f35', '#9d681d'], { lift: 1 }),
    sheet(polygon([[X - 45, 30], [X + 45, 30], [X + 59, 54], [X - 59, 54]]), RED, { lift: 6 }),
    sheet([0, 1, 2].map((i) => polygon([[X - 32 + i * 26, 30], [X - 19 + i * 26, 30], [X - 18 + i * 31, 54], [X - 39 + i * 31, 54]])), CREAM, { lift: 0.8, shadow: 0.1 }),
    sheet(Array.from({ length: 7 }, (_, i) => disc(X - 50.5 + i * 16.9, 55, 8.4)), RED, { lift: 2 }),
    sheet(star5(X, 14, 9), ['#ffe07a', '#eeb033'], { lift: 2 }),
  ];
}
const deck = () => {
  const posts = Array.from({ length: 17 }, (_, k) => 9 + k * 19.2).filter((x) => Math.abs(x - 163) > 27);
  return [sheet(rr(6, 30, 314, 15, 3), CREAM, { lift: 6 }), sheet([rr(8, 6, 128, 4, 2), rr(190, 6, 128, 4, 2), ...posts.map((x) => rr(x, 8, 2.6, 23, 1))], ['#eef2f6', '#a9b6c6'], { lift: 2.4 })];
};
/** The roof, its edge's top at y = 168: the arms the cradle hangs from, the mast, a tank and a little garden. */
function roof() {
  const [X, y] = [159, 168];
  const pot = (x) => [sheet(rr(x - 9, y - 12, 18, 13, 2), ['#c56a50', '#96493a'], { lift: 2 }), sheet([-0.8, -0.4, 0, 0.4, 0.8].map((a) => leaf(x, y - 10, 20, 7, -1.57 + a)), ['#7dba67', '#4f9450'], { lift: 1.8 })];
  const arms = [X - 129.5, X - 32.5];
  return [
    sheet([rr(X + 67, y - 28, 4, 30, 1), rr(X + 105, y - 28, 4, 30, 1)], '#6b4a3a', { lift: 1.4 }),
    sheet(rr(X + 61, y - 74, 54, 48, 4), ['#b57d54', '#84573a'], { lift: 5, ink: { d: [75, 88, 101].map((d) => `M${X + d} ${y - 72}L${X + d} ${y - 28}`).join(''), colour: '#4a2c1a', width: 1.4, opacity: 0.45 } }),
    sheet(polygon([[X + 55, y - 72], [X + 88, y - 100], [X + 121, y - 72]]), TEAL, { lift: 4 }),
    sheet(rr(X - 15, y - 54, 56, 56, 2), PALE, { lift: 5 }),
    sheet(rr(X - 21, y - 59, 68, 9, 2), CREAM, { lift: 3 }),
    sheet(rr(X + 2, y - 38, 22, 40, 2), TEAL, { lift: 1.6 }),
    sheet(polygon([[X + 9, y - 59], [X + 17, y - 59], [X + 14.4, y - 140], [X + 11.6, y - 140]]), STEEL, { lift: 3 }),
    line(`M${X + 5} ${y - 84}L${X + 21} ${y - 84}M${X + 7} ${y - 108}L${X + 19} ${y - 108}`, '#9fb0bf', 2.4),
    glow('mast', X + 13, y - 142, 24, '#ff8a70', 0.7),
    sheet(disc(X + 13, y - 142, 5), RED, { lift: 1.4 }),
    ...arms.map((x) => sheet([rr(x - 3, y - 112, 6, 114, 2), rr(x - 9, y - 116, 18, 8, 2)], ['#e9874a', '#c4602f'], { lift: 3 })),
    sheet(rr(X - 141, y - 120, 121, 7, 3), ['#f0a060', '#cf6c38'], { lift: 3 }),
    sheet(rr(X - WALL - 10, y, WALL * 2 + 20, 20, 3), CREAM, { lift: 6 }),
    ...pot(X + 123),
    ...pot(X + 53),
  ];
}
/** Every window's light at the finish. */
const light = () => [raw(`<g fill="#ffeca6" fill-opacity=".5">${WINDOWS.map((x) => `<path d="${rr(x + 7, 14, WW + 10, WH + 10, 10)}"/>`).join('')}</g>`)];

/* The cradle, its floor's middle at (64, 86); the avatar goes between its two pictures. ------------------------ */

const cradle = (parts) => ({ width: 128, height: 96, draw: () => [place(parts(), 64, 86)] });
const inIt = () => [
  sheet([rr(-51, -78, 5, 60, 2), rr(46, -78, 5, 60, 2), rr(-51, -44, 102, 4, 2)], ['#f0b43a', '#c98420'], { lift: 2.4 }),
  sheet('M-17 -8C-17 -30 -10 -35 0 -35C10 -35 17 -30 17 -8Z', TEAL, { lift: 2.4 }),
  line('M14 -26C24 -26 29 -36 30 -46', '#377c78', 8),
  sheet(disc(30, -48, 5), ['#f7c69a', '#e3a273'], { lift: 1.4 }),
  line('M30 -44L34 -76', '#8a5a34', 3.2),
  sheet(rr(22, -82, 24, 7, 2), ['#5b6778', '#3f4a5a'], { lift: 1.8 }),
];
const inFront = () => [
  sheet(rr(-56, -30, 112, 30, 5), YELLOW, { lift: 5 }),
  clip('box', rr(-56, -30, 112, 30, 5), [sheet([0, 1, 2, 3, 4, 5].map((i) => polygon([[-60 + i * 24, 0], [-50 + i * 24, 0], [-38 + i * 24, -10], [-48 + i * 24, -10]])), RED, { lift: 0.8, shadow: 0.1 })]),
  sheet(rr(-58, -33, 116, 6, 3), CREAM, { lift: 2 }),
  sheet(rr(-60, -4, 120, 7, 3), IRON, { lift: 3 }),
  sheet(polygon([[-46, -20], [-28, -20], [-31, -2], [-43, -2]]), ['#6fb4e4', '#3f86bd'], { lift: 2.6 }),
  line('M-46 -20C-44 -32 -30 -32 -28 -20', '#5b6778', 1.8),
  sheet([disc(-43, -21, 4), disc(-37, -23, 5), disc(-31, -21, 4)], '#ffffff', { lift: 1 }),
];
const cables = () => ['#2a3350', '#c3ccda'].map((colour, i) => line(`M7.5 -90L7.5 194M104.5 -90L104.5 194`, colour, i ? 1.2 : 3.4));

/* The city --------------------------------------------------------------------------------------------------- */

const FAR = ['#8f86bd', '#7a71aa'];
const NEAR = [['#6d6aa3', '#57548c'], ['#7f6f9f', '#66578a'], ['#5a7aa0', '#456288']];
/** A building down past the picture's foot; its windows are lit at random. */
function block(x, w, top, base, paper, seed, { lit = 0.42, off = ['#51608f', '#414f7d'], hat, lift = 4 } = {}) {
  const rnd = random(seed);
  const on = [];
  const dark = [];
  const n = Math.max(1, Math.floor((w - 8) / 15));
  const space = (w - n * 9) / (n + 1);
  for (let y = top + 14; y < base; y += 21) for (let k = 0; k < n; k++) (rnd() < lit ? on : dark).push(rr(x + space + k * (9 + space), y, 9, 12, 1));
  const middle = x + w / 2;
  const hats = {
    tank: () => [
      sheet([rr(middle - 9, top - 9, 2.4, 10, 0), rr(middle + 7, top - 9, 2.4, 10, 0)], '#6b4a3a', { lift: 1 }),
      sheet(rr(middle - 12, top - 30, 24, 22, 2), ['#a5714c', '#7d5236'], { lift: 3 }),
      sheet(polygon([[middle - 14, top - 29], [middle, top - 41], [middle + 14, top - 29]]), ['#7d5236', '#5f3c28'], { lift: 2 }),
    ],
    step: () => [sheet(rr(x + w * 0.2, top - 26, w * 0.6, 30, 1), paper, { lift: 3 }), sheet(rr(middle - 1.5, top - 54, 3, 30, 1), STEEL, { lift: 1 })],
    spire: () => [sheet(polygon([[x + w * 0.12, top + 2], [middle, top - 54], [x + w * 0.88, top + 2]]), ['#6fa89c', '#4a8379'], { lift: 3 }), sheet(rr(middle - 1.2, top - 70, 2.4, 22, 1), STEEL, { lift: 1 })],
  };
  return [...(hat ? hats[hat]() : []), sheet(rr(x, top, w, base + 40 - top, 1), paper, { lift, grain: 0.12 }), sheet(dark, off, { lift: 0.6, shadow: 0, rim: 0.15 }), sheet(on, '#ffdc82', { lift: 0.6, shadow: 0, rim: 0.3 })];
}
const CITY = 800;
/** A row of buildings right across the tile, every one drawn whole again where it crosses an end. */
const buildings = (list, base, paper, options) => list.flatMap(([x, w, top, hat], i) => [x - CITY, x, x + CITY].filter((v) => v + w > -30 && v < CITY + 30).flatMap((v) => block(v, w, top, base, paper(i), i * 7 + 3, { ...options, hat })));
const FAR_ROW = [[4, 44, 112, 'step'], [56, 52, 150], [116, 40, 96, 'spire'], [164, 60, 134], [232, 36, 90, 'step'], [276, 56, 160], [340, 46, 120], [394, 58, 142, 'step'], [460, 40, 104], [508, 54, 156, 'spire'], [570, 42, 100], [618, 58, 138, 'step'], [684, 38, 92], [730, 60, 148]];
const NEAR_ROW = [[-18, 46, 120, 'tank'], [40, 38, 92], [90, 52, 136, 'step'], [154, 40, 84, 'spire'], [206, 58, 124], [276, 44, 100, 'tank'], [334, 56, 140], [402, 46, 112], [460, 50, 86, 'spire'], [522, 40, 130, 'tank'], [574, 56, 104, 'step'], [642, 42, 138], [694, 50, 96, 'tank']];

const street = () => [
  ...around(936, (d) => [sheet(rr(d - 1, 4, 940, 34, 0), ['#d9cfc0', '#b9ad9c'], { lift: 4, rim: 0.4, ink: { d: Array.from({ length: 18 }, (_, i) => `M${d + 20 + i * 52} 6L${d + 10 + i * 52} 34`).join(''), colour: '#7d7264', width: 1.4, opacity: 0.4 } })]),
  sheet(rr(-200, 36, 1340, 180, 1), ['#6a6c86', '#50526c'], { lift: 5 }),
  sheet(around(936, (d) => Array.from({ length: 13 }, (_, i) => rr(d + 6 + i * 72, 72, 40, 6, 2))), ['#fff1d2', '#e4d0a4'], { lift: 0.8, shadow: 0.1 }),
];
const lamp = () => [glow('lamp', 46, 34, 42, '#fff0b0', 0.7), sheet([rr(44, 42, 4, 96, 1), rr(39, 132, 14, 8, 2)], ['#4d5868', '#343d4c'], { lift: 3 }), sheet(rr(38, 24, 16, 20, 5), ['#fff6cf', '#ffdf86'], { lift: 2 }), sheet(polygon([[35, 26], [46, 16], [57, 26]]), ['#4d5868', '#343d4c'], { lift: 2 })];
const wheels = (x, y, r) => [sheet([disc(-x, y, r), disc(x, y, r)], ['#3f4458', '#272b3b'], { lift: 2.4 }), sheet([disc(-x, y, r * 0.42), disc(x, y, r * 0.42)], STEEL, { lift: 0.8 })];
const taxi = () => [
  sheet('M-56 0C-60 -18 -46 -22 -34 -23C-26 -42 22 -42 32 -23C52 -22 60 -16 56 0Z', ['#ffcf4e', '#e9a02e'], { lift: 5 }),
  sheet(['M-26 -23C-20 -36 -6 -36 -2 -36L-2 -23Z', 'M3 -36C16 -36 20 -32 25 -23L3 -23Z'], ['#d6f0f6', '#8fc3d8'], { lift: 1.2 }),
  sheet(Array.from({ length: 9 }, (_, i) => rr(-50 + i * 12, -15 + (i % 2) * 4, 6, 4, 0)), '#3a3f52', { lift: 0.4, shadow: 0 }),
  sheet(rr(-9, -47, 18, 8, 2), CREAM, { lift: 1.6 }),
  ...wheels(33, 2, 11),
  sheet(disc(-55, -9, 3.6), '#fff6cf', { lift: 0.8 }),
];
const bus = () => [sheet(rr(-66, -56, 132, 56, 8), ['#58a7a0', '#357a76'], { lift: 5 }), sheet([0, 1, 2, 3].map((i) => rr(-58 + i * 30, -48, 25, 22, 3)), LIT, { lift: 1.2 }), sheet(rr(-66, -20, 132, 5, 1), CREAM, { lift: 0.8 }), ...wheels(40, 2, 12)];

/* In the air ---------------------------------------------------------------------------------------------------- */

const pigeon = () => [
  sheet('M0 0C-14 -26 -40 -34 -62 -30C-46 -22 -34 -8 -20 8Z', ['#a9b4c8', '#8390aa'], { lift: 3 }),
  sheet('M-34 6C-20 -10 6 -12 24 -2L36 3L24 10C6 18 -16 16 -34 12L-58 18L-52 8L-60 -2Z', ['#c5cddb', '#9ba7bd'], { lift: 3 }),
  sheet('M8 -5C18 -8 28 -4 32 2C28 9 20 11 12 10Z', ['#6fae9a', '#5b7fae'], { lift: 1.4 }),
  sheet('M-4 2C2 -26 24 -42 48 -44C36 -30 24 -10 12 6Z', ['#d6dce7', '#aab5c9'], { lift: 3.4 }),
  line('M8 -8C14 -18 24 -28 34 -34', '#6b7890', 3, 0.7),
  sheet(disc(25, 1, 2), '#1d1a20', { lift: 0.3, shadow: 0 }),
  sheet(polygon([[33, 1], [43, 5], [33, 7]]), '#e2964a', { lift: 0.8 }),
];
const helicopter = () => [
  sheet(['M14 -8L74 -14L76 -6L16 8Z', polygon([[66, -14], [80, -34], [84, -34], [78, -8]])], ['#5b9fd0', '#3c7cb0'], { lift: 3 }),
  sheet(ell(80, -22, 3, 15), STEEL, { lift: 1.4 }),
  sheet('M-44 4C-44 -20 -20 -26 4 -24C24 -22 30 -8 24 8C16 22 -30 24 -44 4Z', ['#6fb4e4', '#3f86bd'], { lift: 5 }),
  sheet('M-42 2C-40 -16 -24 -21 -10 -21L-10 3Z', ['#d6f0f6', '#9bcfdf'], { lift: 1.4 }),
  sheet('M-36 11C-10 17 10 15 25 5C22 13 14 19 -8 19C-22 19 -32 16 -36 11Z', CREAM, { lift: 1 }),
  sheet([rr(-34, 28, 56, 4, 2), rr(-22, 18, 3, 12, 1), rr(8, 18, 3, 12, 1)], IRON, { lift: 2 }),
  sheet(rr(-9, -36, 5, 14, 1), IRON, { lift: 1.4 }),
  sheet([ell(-46, -37, 42, 3), ell(33, -37, 42, 3)], ['#eef2f6', '#aebaca'], { lift: 2 }),
  sheet(disc(-6.5, -37, 5), RED, { lift: 1.4 }),
];
const plane = () => {
  const edge = (d) => `M34 ${d}C60 ${d - 9} 82 ${d + 9} 108 ${d}C132 ${d - 8} 150 ${d + 7} 172 ${d}`;
  return [
    line('M18 0L36 0', '#4d5868', 1.6),
    sheet(`${edge(-13)}L164 1L172 14C150 21 132 6 108 14C82 23 60 5 34 14Z`, CREAM, { lift: 3 }),
    sheet([56, 82, 108, 134].map((x, i) => star5(x, i % 2 ? 2 : 0, 7)), RED, { lift: 1.2 }),
    sheet(polygon([[8, -3], [20, -20], [26, -20], [22, 2]]), YELLOW, { lift: 2 }),
    sheet('M-40 0C-38 -12 -10 -13 6 -8L24 -3L24 3L4 8C-14 13 -38 11 -40 0Z', RED, { lift: 4 }),
    sheet('M-14 -10C-10 -18 2 -18 6 -8Z', ['#d6f0f6', '#9bcfdf'], { lift: 1.6 }),
    sheet('M-22 1C-14 -4 6 -4 12 2L-2 22L-14 22Z', YELLOW, { lift: 3 }),
    sheet(ell(-43, 0, 3, 16), STEEL, { lift: 1.4 }),
    sheet(disc(-42, 0, 4), CREAM, { lift: 1 }),
  ];
};
const hook = () => [
  line('M66 -20L66 150', '#4d5868', 9),
  sheet(rr(39, 146, 54, 38, 8), ['#f0a92e', '#c98420'], { lift: 4, shadow: 0 }),
  sheet('M59 184L73 184L73 210C97 218 95 258 65 260C41 260 33 240 37 226L49 228C47 240 53 248 65 248C81 246 81 226 59 220Z', IRON, { lift: 4, shadow: 0 }),
];

export const PICTURES = {
  // Two views tall: dusk over the street, night over the roof.
  sky: skyPicture(1000, [[0, '#1c2360'], [0.3, '#38398a'], [0.5, '#5b6cb4'], [0.68, '#a688c0'], [0.85, '#f4b79a'], [1, '#fbdcae']]),
  stars: { width: 420, height: 520, tile: 'x', draw: () => starTile(420, 520, 18, 31) },
  moon: LADDER['far-moon'],
  cloud: { width: 100, height: 56, draw: () => [puff(49, 30, 43, 3, ['#e6dcf0', '#b7a6d0'], 5)] },
  far: { width: CITY, height: 440, tile: 'x', backdrop: true, draw: () => buildings(FAR_ROW, 440, () => FAR, { lift: 2.4, lit: 0.4, off: '#7269a0' }) },
  near: { width: CITY, height: 330, tile: 'x', backdrop: true, draw: () => buildings(NEAR_ROW, 330, (i) => NEAR[i % 3], { lit: 0.45 }) },
  body: { width: 306, height: 104, tile: 'y', draw: body },
  ...floors(true),
  ...floors(false),
  lobby: { width: 300, height: 152, draw: lobby },
  deck: { width: 332, height: 56, draw: deck },
  roof: { width: 324, height: 200, draw: roof },
  street: { width: 936, height: 112, tile: 'x', backdrop: true, draw: street },
  lamp: { width: 92, height: 146, draw: lamp },
  taxi: { width: 134, height: 76, draw: () => [place(taxi(), 66, 54, 1.05)] },
  bus: { width: 152, height: 84, draw: () => [place(bus(), 74, 64)] },
  cables: { width: 112, height: 104, tile: 'y', draw: cables },
  'cradle-back': cradle(inIt),
  'cradle-front': cradle(inFront),
  light: { width: 320, height: 104, blur: 6, soft: true, draw: light },
  pigeon: { width: 66, height: 46, draw: () => [place(pigeon(), 34, 25, 0.48, 1, -8)] },
  helicopter: { width: 112, height: 62, draw: () => [place(helicopter(), 56, 37, 0.58, 1, -5)] },
  plane: { width: 158, height: 42, draw: () => [place(plane(), 35, 19, 0.7)] },
  'close-hook': { width: 130, height: 290, blur: 4, soft: true, draw: hook },
};
