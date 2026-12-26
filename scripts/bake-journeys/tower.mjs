/**
 * Rapunzel's Tower in cut paper: a frog hops up the loose stones of a tower to the window at the top. Sizes are
 * CSS px; where each picture goes is in src/screens/journeys/paper/tower/scene.ts.
 */
import { cutOut, group, random, sheet } from './paper.mjs';
import { ell, glow, place, puff, raw, row, rr, skyPicture, sunPicture } from './parts.mjs';
import { disc, fir, leaf, polygon, smooth, sprig } from './shapes.mjs';
import { clip, line } from './space.mjs';

/* The tower -------------------------------------------------------------------------------- */

const STONE = [['#e9dcc6', '#cdbca2'], ['#f2e8d6', '#dccdb4'], ['#d8c7ac', '#bfab90']];
/** Its wall, 246 wide from x = 20, repeating up: a light edge on the left, a dark one on the right. */
const wall = () => [
  sheet(rr(20, -120, 246, 500, 0), '#dccdb5', { lift: 10 }),
  sheet(rr(21, -120, 15, 500, 0), '#f1e7d4', { lift: 1, shadow: 0.1 }),
  sheet(rr(246, -120, 19, 500, 0), '#c3af95', { lift: 0.6, shadow: 0, rim: 0.1 }),
];
/** The wall's own stones beside one loose stone (0: on the left, at x = 61; 1: on the right, at 161), never behind it. */
function wallStones(seed, side) {
  const rnd = random(seed);
  const loose = side ? 161 : 61;
  const sets = [[], []];
  for (const [i, y] of [5, 41, 77].entries())
    for (let k = 0; k < 6; k++) {
      if (rnd() > 0.64) continue;
      const w = 30 + rnd() * 18;
      const x = 8 + (i % 2) * 20 + k * 42;
      const h = 20 + rnd() * 6;
      if (x + w > 240 || (x < loose + 53 && x + w > loose - 53 && y < 84 && y + h > 20)) continue;
      sets[rnd() > 0.5 ? 1 : 0].push(rr(x, y, w, h, 5));
    }
  return [sets[0].length ? sheet(sets[0], STONE[1], { lift: 1.8, shadow: 0.3 }) : null, sets[1].length ? sheet(sets[1], STONE[2], { lift: 1.8, shadow: 0.3 }) : null].filter(Boolean);
}

/** A loose stone, 92 x 50, its top at y = 10, with moss over it and a shadow that follows its bottom edge. */
function stone(seed, read) {
  const rnd = random(seed);
  const [l, r, top] = [10, 102, 10];
  const drops = Array.from({ length: 9 }, (_, k) => [r - 3 - k * 10.75, top + (k % 2 ? 12 + rnd() * 5 : 7 + rnd() * 2)]);
  const n = (v) => v.toFixed(1);
  const moss = `M${l - 1} ${top + 10}C${l - 2} ${top - 2} ${l + 3} ${top - 4} ${l + 10} ${top - 4}C${l + 30} ${top - 6} ${r - 30} ${top - 3} ${r - 10} ${top - 4}C${r - 3} ${top - 4} ${r + 2} ${top - 2} ${r + 1} ${top + 10}${drops
    .map((p, k) => {
      const from = k ? drops[k - 1] : [r + 1, top + 10];
      const mid = n((from[0] + p[0]) / 2);
      return `C${mid} ${n(from[1])} ${mid} ${n(p[1])} ${n(p[0])} ${n(p[1])}`;
    })
    .join('')}Z`;
  return [
    raw(`<path filter="url(#under)" d="${rr(l + 1.5, top + 6, 91, 51, 7)}" fill="#4a3826" opacity=".5"/>`, `<filter id="under" filterUnits="userSpaceOnUse" x="0" y="0" width="116" height="90"><feGaussianBlur stdDeviation="1.1"/></filter>`),
    sheet(rr(l, top, 92, 50, 7), STONE[2], { lift: 2, shadow: 0.18, rim: 0.7 }),
    sheet(moss, read ? ['#8fc060', '#5f9648'] : ['#bccbaa', '#9db38c'], { lift: 2 }),
  ];
}
const badge = (x, y, read) => [sheet(disc(x, y, 23), read ? '#c98a4e' : '#dfe3d2', { lift: 3 }), sheet(disc(x, y, 19), read ? ['#fff6df', '#f1dfb8'] : ['#f3f1e4', '#dfe3d2'], { lift: 1.2 })];
const stones = (name, read) =>
  Object.fromEntries([3, 21].map((seed, i) => [`stone-${i + 1}${name}`, { width: 116, height: 74, draw: () => [...stone(seed, read), ...badge(56, 36, read)] }]));

const VINES = [['#5fa457', '#37763f'], ['#79b95f', '#4b8b4b']];
const ivy = (from, bend, to, pairs, size, seed) => {
  const s = sprig(from, bend, to, pairs, size, { width: 0.62, open: 1.05 });
  return [line(s.stem, '#4e6b3a', 2.4), sheet(s.paths, VINES[seed % 2], { lift: 3, ink: { d: s.veins, colour: '#123c27', width: 0.9 } })];
};
/** The arched door, chained shut: its foot's middle is at (62, 156). */
function door() {
  const D = (w, t) => `M${62 - w} 156L${62 - w} ${t + w}C${62 - w} ${t + w * 0.4} ${62 - w * 0.55} ${t} 62 ${t}C${62 + w * 0.55} ${t} ${62 + w} ${t + w * 0.4} ${62 + w} ${t + w}L${62 + w} 156Z`;
  const links = (x0, y0, x1, y1) =>
    Array.from({ length: 10 }, (_, i) => {
      const t = (i + 0.5) / 10;
      const turn = Math.atan2(y1 - y0, x1 - x0) * 57.3;
      return place([sheet(i % 2 ? rr(-6.5, -2, 13, 4, 2) : rr(-7, -4.4, 14, 8.8, 4.4) + rr(-3.8, -1.8, 7.6, 3.6, 1.8, true), ['#b9c0cb', '#7b8494'], { lift: 1.8 })], x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * 3.14) * 5, 1, 1, turn);
    });
  return [
    sheet(D(47, 16), ['#b8a68e', '#958169'], { lift: 4 }),
    sheet(D(37, 27), ['#9a6238', '#6f4224'], { lift: 2.4, ink: { d: 'M43 38L43 156M62 30L62 156M81 38L81 156', colour: '#3c1f12', width: 1.8, opacity: 0.5 } }),
    sheet([rr(25, 60, 28, 6, 2), rr(25, 122, 28, 6, 2)], ['#6b7482', '#4b5360'], { lift: 1.4 }),
    ...links(20, 54, 104, 126),
    ...links(20, 126, 104, 54),
    line('M53 90L53 80C53 67 71 67 71 80L71 90', '#8a93a3', 4.6),
    sheet(rr(47, 87, 30, 26, 5), ['#f3cd77', '#c98f35'], { lift: 3.6 }),
    sheet('M58.5 98C58.5 93 65.5 93 65.5 98C65.5 100 64 101 63.6 102L65 108L59 108L60.4 102C60 101 58.5 100 58.5 98Z', '#4a2415', { lift: 0.3, shadow: 0 }),
    ...ivy([115, 162], [129, 70], [79, 16], 8, 19, 1),
    ...ivy([13, 162], [9, 136], [19, 82], 4, 15, 2),
  ];
}
/** The ivy window, a book wide inside: a cover stands in it on its sill. Its middle is at x = 46. */
const window = () => {
  const arch = (w, t, b) => `M${46 - w} ${b}L${46 - w} ${t + w}C${46 - w} ${t + w * 0.35} ${46 - w * 0.5} ${t} 46 ${t}C${46 + w * 0.5} ${t} ${46 + w} ${t + w * 0.35} ${46 + w} ${t + w}L${46 + w} ${b}Z`;
  return [
    sheet(arch(34, 8, 88), ['#b8a68e', '#958169'], { lift: 3 }),
    sheet(arch(26, 17, 88), ['#3f5580', '#2c3c62'], { lift: 1.4 }),
    line('M46 18L46 88M20 52L72 52', '#8a6a48', 3),
    sheet(rr(7, 86, 78, 9, 3), ['#d8c7ac', '#b09a7e'], { lift: 3 }),
    ...ivy([84, 98], [60, 112], [12, 100], 6, 13, 1),
  ];
};

/* The top: x = 160 is the tower's middle -------------------------------------------------------- */

const VIOLET = [['#a587d8', '#8a68c0'], ['#b89ae4', '#9a79cc']];
const roof = () => [
  sheet(rr(25, 168, 270, 18, 4), ['#d8c7ac', '#b09a7e'], { lift: 4 }),
  sheet('M11 174C73 120 137 90 160 38C183 90 247 120 309 174Z', ['#8f6cc4', '#6a4a9e'], { lift: 8 }),
  ...[[138, 9], [92, 7], [60, 5], [34, 3]].map(([w, n], k) => {
    const y = 166 - k * 32;
    const q = w / n;
    const tiles = Array.from({ length: n }, (_, i) => {
      const x = 160 - w + (i + 0.5) * 2 * q;
      const [a, b] = [(x - q).toFixed(1), (x + q).toFixed(1)];
      return `M${a} ${y - 16}L${b} ${y - 16}L${b} ${y - 6}C${b} ${y + 4} ${a} ${y + 4} ${a} ${y - 6}Z`;
    });
    return sheet(tiles, VIOLET[k % 2], { lift: 2, shadow: 0.3 });
  }),
  sheet(disc(160, 36, 6), ['#ffe07a', '#eeb033'], { lift: 2.4 }),
];
const HAIR = ['#ffdc7a', '#eab043'];
const SKIN = ['#fbd3b0', '#eeb48c'];
/** Rapunzel in her window: 198 across the still is x = 78 here, and 202 down is y = 14. */
function tall() {
  const [wx, wb, wt] = [198, 348, 202];
  const [fx, fy] = [206, 274];
  const arch = (q, t) => `M${wx - q} ${wb}L${wx - q} ${t + q}C${wx - q} ${t + q * 0.42} ${wx - q * 0.55} ${t} ${wx} ${t}C${wx + q * 0.55} ${t} ${wx + q} ${t + q * 0.42} ${wx + q} ${t + q}L${wx + q} ${wb}Z`;
  const flowers = [[-14, -24], [-2, -29], [11, -27]];
  const girl = [
    sheet(`M${fx - 31} ${wb + 4}C${fx - 40} ${fy + 20} ${fx - 38} ${fy - 34} ${fx} ${fy - 36}C${fx + 38} ${fy - 34} ${fx + 40} ${fy + 20} ${fx + 34} ${wb + 4}Z`, HAIR, { lift: 3 }),
    sheet(`M${fx - 30} ${wb + 6}C${fx - 28} ${fy + 34} ${fx - 16} ${fy + 28} ${fx} ${fy + 28}C${fx + 16} ${fy + 28} ${fx + 28} ${fy + 34} ${fx + 30} ${wb + 6}Z`, ['#e58ab4', '#c2608f'], { lift: 3 }),
    sheet(rr(fx - 7, fy + 16, 14, 17, 5), SKIN, { lift: 1 }),
    sheet(`M${fx - 15} ${fy + 30}C${fx - 8} ${fy + 40} ${fx + 8} ${fy + 40} ${fx + 15} ${fy + 30}L${fx + 18} ${fy + 35}C${fx + 8} ${fy + 46} ${fx - 8} ${fy + 46} ${fx - 18} ${fy + 35}Z`, '#fff6e0', { lift: 1.2 }),
    sheet(ell(fx, fy, 23, 24), SKIN, { lift: 2.4 }),
    sheet(`M${fx - 25} ${fy + 4}C${fx - 28} ${fy - 24} ${fx - 10} ${fy - 31} ${fx + 2} ${fy - 29}C${fx + 20} ${fy - 29} ${fx + 28} ${fy - 14} ${fx + 25} ${fy + 5}C${fx + 20} ${fy - 6} ${fx + 10} ${fy - 14} ${fx + 2} ${fy - 17}C${fx - 8} ${fy - 12} ${fx - 20} ${fy - 8} ${fx - 25} ${fy + 4}Z`, HAIR, { lift: 2.2 }),
    sheet([disc(fx - 9, fy + 2, 2.7), disc(fx + 8, fy + 2, 2.7)], '#3b2a24', { lift: 0.2, shadow: 0 }),
    line(`M${fx - 7} ${fy + 11}C${fx - 3} ${fy + 15} ${fx + 3} ${fy + 15} ${fx + 7} ${fy + 11}`, '#b0503f', 1.9),
    sheet([disc(fx - 14, fy + 9, 3.6), disc(fx + 14, fy + 9, 3.6)], '#f5a08c', { lift: 0.1, shadow: 0, rim: 0 }),
    sheet(flowers.flatMap(([a, b]) => [0, 1, 2, 3, 4].map((k) => disc(fx + a + Math.cos(k * 1.257) * 3.4, fy + b + Math.sin(k * 1.257) * 3.4, 2.6))), ['#ffffff', '#f6d9e6'], { lift: 1.2 }),
    sheet(flowers.map(([a, b]) => disc(fx + a, fy + b, 1.8)), '#eeb033', { lift: 0.4 }),
  ];
  return [place([sheet(arch(72, 192), ['#d8c7ac', '#b09a7e'], { lift: 4 }), sheet(arch(62, wt), ['#5a4a80', '#43366a'], { lift: 1.6 }), clip('pane', arch(62, wt), [glow('inside', wx, wt + 60, 90, '#ffd98a', 0.5), ...girl])], -120, -186)];
}
/** Her arm, reaching out to the frog: the hand is at (8, 14). */
const arm = () => [line('M38 9L14 16', '#1d2b22', 10, 0.2), line('M40 7L14 14', '#d873a2', 9.5), sheet(disc(9, 14, 6), SKIN, { lift: 1.6 })];
const sill = (read) => [sheet(rr(12, 12, 226, 38, 8), ['#d3c3ab', '#a8937a'], { lift: 7 }), sheet(rr(8, 8, 234, 10, 4), ['#f2e8d6', '#d8c7ac'], { lift: 2.4 }), ...badge(121, 35, read)];
/** Her braid: over the sill at the top left, then straight down beside the stones. */
function braid() {
  const points = Array.from({ length: 27 }, (_, i) => {
    const t = i / 26;
    return t < 0.2 ? [14 + (t / 0.2) ** 2 * 50, 12 + (t / 0.2) * 52] : [64 + Math.sin((t - 0.2) * 7) * 2.6, 64 + ((t - 0.2) / 0.8) * 244];
  });
  const [x, y] = points.at(-1);
  return [
    line(`M${points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`, '#8f5f1c', 19, 0.35),
    ...points.map(([a, b], i) => place([sheet(i % 2 ? 'M-11 -5C-4 -9 6 -7 11 3C5 9 -6 8 -11 -5Z' : 'M11 -5C4 -9 -6 -7 -11 3C-5 9 6 8 11 -5Z', HAIR, { lift: 1.8, shadow: 0.34 })], a, b, 0.94)),
    sheet([leaf(x - 1, y + 8, 26, 11, 1.85), leaf(x, y + 8, 29, 11, 1.57), leaf(x + 1, y + 8, 26, 11, 1.3)], HAIR, { lift: 2 }),
    sheet([leaf(x, y + 7, 17, 12, 2.9), leaf(x, y + 7, 17, 12, 0.24)], ['#e58ab4', '#c2608f'], { lift: 2 }),
    sheet(disc(x, y + 7, 4.4), ['#f3a6c8', '#d6789f'], { lift: 1.4 }),
  ];
}

/* The frog, sitting to face us, its feet at (0, 0), 64 tall -------------------------------------------- */

const LIGHT = ['#8ccf5c', '#559f40'];
const DARK = ['#6fb84b', '#3f8436'];
const frog = (crown) => [
  sheet('M-22 -26C-42 -22 -44 -2 -30 0C-20 2 -12 -4 -10 -14Z', DARK, { lift: 2.4 }),
  sheet('M22 -26C42 -22 44 -2 30 0C20 2 12 -4 10 -14Z', DARK, { lift: 2.4 }),
  sheet(['M-32 -4L-44 1L-36 1L-38 5L-29 2L-26 5L-22 0Z', 'M32 -4L44 1L36 1L38 5L29 2L26 5L22 0Z'], LIGHT, { lift: 1.6 }),
  sheet('M-20 -34C-25 -16 -20 -1 0 0C20 -1 25 -16 20 -34Z', LIGHT, { lift: 3 }),
  sheet('M-13 -30C-17 -14 -12 -3 0 -3C12 -3 17 -14 13 -30Z', ['#eef5c0', '#cfe194'], { lift: 1.2 }),
  sheet(['M-17 -18C-21 -8 -19 0 -12 3L-5 1C-9 -4 -10 -12 -9 -20Z', 'M17 -18C21 -8 19 0 12 3L5 1C9 -4 10 -12 9 -20Z'], LIGHT, { lift: 2 }),
  sheet([disc(-15, -55, 9.5), disc(15, -55, 9.5)], LIGHT, { lift: 2.6 }),
  sheet('M-29 -42C-29 -55 -16 -58 0 -58C16 -58 29 -55 29 -42C28 -31 14 -27 0 -27C-14 -27 -28 -31 -29 -42Z', LIGHT, { lift: 3.2 }),
  sheet([disc(-15, -56, 6.8), disc(15, -56, 6.8)], '#fffdf2', { lift: 1 }),
  sheet([disc(-14, -55.5, 4), disc(14, -55.5, 4)], '#1d2430', { lift: 0.4, shadow: 0 }),
  sheet([disc(-15.4, -57, 1.3), disc(12.6, -57, 1.3)], '#fff', { lift: 0.1, shadow: 0, rim: 0 }),
  line('M-17 -40C-10 -33 10 -33 17 -40', '#2f5a2a', 1.9),
  sheet([disc(-21, -40, 3), disc(21, -40, 3)], '#f5a98a', { lift: 0.2, shadow: 0, rim: 0 }),
  ...(crown
    ? [
        sheet('M-13 -60L-16 -77L-7 -69L0 -81L7 -69L16 -77L13 -60C5 -57 -5 -57 -13 -60Z', ['#ffe07a', '#eeb033'], { lift: 2.4 }),
        sheet([disc(0, -65, 2.4), disc(-8, -64, 1.6), disc(8, -64, 1.6)], ['#f28cb0', '#d6608c'], { lift: 0.6 }),
      ]
    : []),
];
const frogPicture = (crown) => ({ width: 108, height: 104, draw: () => [cutOut(group(frog(crown), 'translate(54 88) scale(0.92)'), 108, 104)] });

/* The country round it ----------------------------------------------------------------------------- */

const castle = () => {
  const wallPaper = ['#d9d3ea', '#b8b0d4'];
  return [
    place(
      [
        sheet([rr(-34, -40, 68, 44, 1), rr(-46, -62, 18, 66, 1), rr(28, -66, 18, 70, 1), rr(-10, -86, 20, 90, 1)], wallPaper, { lift: 2.4, grain: 0.08 }),
        sheet([polygon([[-51, -60], [-37, -90], [-23, -60]]), polygon([[23, -64], [37, -96], [51, -64]]), polygon([[-15, -84], [0, -122], [15, -84]])], ['#a79bd0', '#8a7dba'], { lift: 2, grain: 0.08 }),
        sheet([rr(-3, -70, 6, 11, 3), rr(-40, -46, 5, 9, 2), rr(34, -50, 5, 9, 2)], '#fff0b8', { lift: 0.4 }),
      ],
      38,
      80,
      0.62,
    ),
  ];
};
const GREENS = [[['#4f9450', '#36753f'], ['#74b45f', '#549349']], [['#5fa457', '#448548'], ['#8dc66c', '#6cae58']], [['#3f8350', '#2c6640'], ['#5fa062', '#45834e']]];
const bush = (x, y, s, green, seed) => {
  const rnd = random(seed);
  const round = (n, a, b, cx, cy, j) => smooth(Array.from({ length: n }, (_, k) => [cx + Math.cos((k / n) * 6.283) * (k % 2 ? a : b) * s * (1 + (rnd() - 0.5) * j), cy + Math.sin((k / n) * 6.283) * (k % 2 ? a : b) * s * (1 + (rnd() - 0.5) * j)]));
  return [sheet(round(18, 38, 33, x, y, 0.08), green[0], { lift: 4 }), sheet(round(14, 21, 18, x - 7 * s, y - 9 * s, 0), green[1], { lift: 2.4 })];
};
const LAND = 800;
/** Hills with firs, and a row of treetops in front: x = 400 is behind the tower. */
function trees() {
  const firs = [[40, 74, 86, 44], [92, 80, 60, 34], [150, 70, 78, 42], [228, 78, 90, 46], [262, 84, 62, 34], [560, 82, 92, 46], [598, 88, 68, 36], [668, 72, 74, 40], [730, 80, 90, 46], [768, 86, 60, 32]];
  const tops = [[16, 142, 1, 2], [66, 160, 1.2, 0], [128, 140, 0.95, 1], [180, 164, 1.15, 2], [236, 138, 1, 0], [276, 166, 1.1, 1], [330, 142, 1, 2], [384, 164, 1.15, 0], [434, 140, 1, 1], [484, 162, 1.1, 2], [532, 168, 1.15, 0], [582, 140, 1.05, 1], [640, 162, 1.2, 2], [700, 142, 0.95, 0], [752, 164, 1.1, 1], [796, 176, 0.9, 2]];
  return [
    row(LAND, 48, 100, 36, 330, 5, ['#9ccb93', '#7fb47a'], { lift: 5 }),
    sheet(firs.flatMap(([x, b, h, w]) => fir(x, b, h, w, 5)), ['#5b9a72', '#3f7a58'], { lift: 3.4 }),
    row(LAND, 96, 80, 20, 330, 8, ['#7dba67', '#5e9d53'], { lift: 6 }),
    ...tops.flatMap(([x, y, s, g], i) => [x - LAND, x, x + LAND].filter((v) => v > -70 && v < LAND + 70).flatMap((v) => bush(v, y, s, GREENS[g], i + 3))),
    row(LAND, 206, 80, 18, 330, 3, ['#5fa457', '#5e9d53'], { lift: 6 }),
  ];
}
function ground() {
  const rnd = random(9);
  const flower = (x, y, c) => [sheet([0, 1, 2, 3, 4].map((k) => disc(x + Math.cos(k * 1.257) * 3.6, y + Math.sin(k * 1.257) * 3.6, 2.7)), c, { lift: 1.4 }), sheet(disc(x, y, 1.9), '#e2963a', { lift: 0.4 })];
  const grass = Array.from({ length: 116 }, (_, i) => leaf(8 + i * 6.8 + rnd() * 4, 90 + rnd() * 20, 16 + rnd() * 10, 4, -1.57 + (rnd() - 0.5) * 0.7));
  const flowers = Array.from({ length: 44 }, (_, i) => flower(10 + i * 18 + rnd() * 8, 84 + rnd() * 24, ['#ff9ab4', '#fff6e0', '#f7c44f', '#b79be8'][i % 4]));
  return [row(LAND, 18, 100, 10, 200, 5, ['#6fae5b', '#4f8f49'], { lift: 7 }), row(LAND, 88, 100, 12, 200, 9, ['#5a9d50', '#3d7d42'], { lift: 7 }), sheet(grass, ['#7fc065', '#529549'], { lift: 2 }), ...flowers.flat()];
}

const bluebird = () => [
  sheet('M0 0C-14 -26 -40 -34 -62 -30C-46 -22 -34 -8 -20 8Z', ['#6fb4e4', '#4a90cc'], { lift: 3 }),
  sheet('M-34 6C-20 -10 6 -12 24 -2L36 3L24 9C6 18 -16 16 -34 12L-60 20L-52 8L-62 -4Z', ['#7fc2ee', '#4f98d4'], { lift: 3 }),
  sheet('M-12 9C0 14 12 13 24 8C16 1 -2 3 -12 9Z', ['#f7b27a', '#e8894e'], { lift: 1, shadow: 0.2 }),
  sheet('M-4 2C2 -26 24 -42 48 -44C36 -30 24 -10 12 6Z', ['#8fcdf2', '#5ca6dc'], { lift: 3.4 }),
  sheet(disc(23, 0, 2.2), '#1d1a20', { lift: 0.3, shadow: 0 }),
  sheet(polygon([[33, 0], [44, 4], [33, 6]]), '#f0b03e', { lift: 0.8 }),
];
const star = (x, y, r) => polygon(Array.from({ length: 8 }, (_, k) => [x + Math.cos(k * 0.785) * (k % 2 ? r * 0.4 : r * 1.6), y + Math.sin(k * 0.785) * (k % 2 ? r * 0.4 : r * 1.6)]));

export const PICTURES = {
  // Two views tall: day over the meadow, and the evening round the roof.
  sky: skyPicture(1000, [[0, '#8a86c8'], [0.14, '#d9a9c4'], [0.27, '#fbd9b0'], [0.36, '#dfe6e0'], [0.46, '#86c7df'], [0.78, '#c4e6e0'], [0.9, '#fbeccb'], [1, '#fbeccb']]),
  sun: sunPicture(136),
  cloud: { width: 92, height: 52, draw: () => [puff(45, 28, 40, 3, ['#ffffff', '#e6eef0'], 5)] },
  'cloud-pink': { width: 104, height: 58, draw: () => [puff(51, 31, 45, 9, ['#fff4f0', '#ecd3dc'], 5)] },
  'far-hills': { width: 768, height: 260, tile: 'x', backdrop: true, draw: () => [row(768, 64, 128, 54, 330, 3, ['#bcdac4', '#a2c8ac'], { lift: 4 })] },
  castle: { width: 78, height: 88, draw: castle },
  trees: { width: LAND, height: 260, tile: 'x', backdrop: true, draw: trees },
  wall: { width: 290, height: 256, tile: 'y', draw: wall },
  ...Object.fromEntries([[0, 4], [0, 9], [0, 15], [1, 5], [1, 12], [1, 19]].map(([side, seed], i) => [`wall-${side ? 'right' : 'left'}-${(i % 3) + 1}`, { width: 246, height: 106, draw: () => wallStones(seed, side) }])),
  ...stones('', true),
  ...stones('-pale', false),
  'start-stone': { width: 116, height: 74, draw: () => stone(40, true) },
  door: { width: 136, height: 166, draw: door },
  'ivy-window': { width: 96, height: 114, draw: window },
  ivy: {
    width: 62,
    height: 120,
    tile: 'y',
    draw: () => [
      line('M31 -60C36 -30 36 30 31 60C26 90 26 150 31 180', '#4e6b3a', 2.4),
      sheet([-2, -1, 0, 1, 2, 3, 4, 5].flatMap((k) => [leaf(31, 14 + k * 30, 24, 14, -0.5), leaf(31, 14 + k * 30, 24, 14, -2.64)]), VINES[1], { lift: 3 }),
    ],
  },
  'ivy-tip': { width: 62, height: 150, draw: () => [...ivy([31, 152], [36, 80], [22, 12], 5, 25, 1)] },
  'ivy-tail': { width: 62, height: 130, draw: () => ivy([31, -2], [22, 60], [44, 118], 5, 25, 1) },
  roof: { width: 320, height: 194, draw: roof },
  rapunzel: { width: 164, height: 166, draw: tall },
  'sill-read': { width: 250, height: 62, draw: () => sill(true) },
  sill: { width: 250, height: 62, draw: () => sill(false) },
  braid: { width: 84, height: 352, draw: braid },
  arm: { width: 46, height: 28, draw: arm },
  frog: frogPicture(false),
  'frog-crowned': frogPicture(true),
  sparks: { width: 90, height: 52, draw: () => [sheet([star(20, 18, 5), star(72, 12, 4), star(8, 40, 3.4)], ['#fff3b8', '#ffd55e'], { lift: 1.4 })] },
  ground: { width: LAND, height: 124, tile: 'x', backdrop: true, draw: ground },
  bluebird: { width: 74, height: 50, draw: () => [place(bluebird(), 38, 27, 0.54, 1, -8)] },
  petals: {
    width: 80,
    height: 130,
    draw: () => {
      const rnd = random(8);
      return [sheet(Array.from({ length: 6 }, (_, i) => leaf(14 + rnd() * 48, 12 + i * 19 + rnd() * 6, 9 + rnd() * 5, 6, rnd() * 6.28)), ['#ffc4d4', '#f08fae'], { lift: 2 })];
    },
  },
  'close-branch': { width: 300, height: 260, blur: 6, soft: true, draw: () => [place([sheet(sprig([0, 0], [70, 30], [150, 96], 5, 92, { width: 0.5, open: 0.85 }).paths, ['#3f8a4d', '#286138'], { lift: 4, shadow: 0 })], 30, 110, 1.1, 1, -30)] },
};
