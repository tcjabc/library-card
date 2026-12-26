/**
 * Rocket Through Space in cut paper: a chain up from the launchpad through the air, past the moon and the asteroid
 * belt to a new planet, and the rocket beside it. Sizes are CSS px; where each picture goes is in src/screens/journeys/paper/rocket/scene.ts.
 */
import { bird } from './balloon.mjs';
import { random, sheet } from './paper.mjs';
import { bigLink, ell, glow, LINKS, place, puff, row, rr, skyPicture, smallLinks } from './parts.mjs';
import { disc, leaf, polygon, smooth } from './shapes.mjs';
import { asteroid, clip, CREAM, GOLD, line, planet, RED, SHOOTING, starTile, STEEL, TEAL } from './space.mjs';

/* The rocket round its window (0, 0): its nose at -104, its fins' feet at 84. ---------- */

const flame = () => [
  sheet('M-19 60C-34 84 -14 104 0 146C14 104 34 84 19 60Z', ['#f7862f', '#ea5b30'], { lift: 3 }),
  sheet('M-12 60C-20 80 -8 92 0 118C8 92 20 80 12 60Z', ['#ffd25e', '#f9a73e'], { lift: 2 }),
  sheet('M-6 60C-9 72 -3 80 0 92C3 80 9 72 6 60Z', '#fff6d6', { lift: 1 }),
];
const rocketBack = () => [
  sheet(['M-24 14C-48 28 -60 54 -56 84C-46 68 -34 60 -18 58Z', 'M24 14C48 28 60 54 56 84C46 68 34 60 18 58Z'], RED, { lift: 4 }),
  sheet(rr(-17, 54, 34, 14, 4), ['#8c98a8', '#5b6778'], { lift: 2 }),
  sheet('M0 -104C28 -74 38 -28 35 14C33 38 28 52 22 60L-22 60C-28 52 -33 38 -35 14C-38 -28 -28 -74 0 -104Z', CREAM, { lift: 6 }),
  sheet('M0 -104C16 -87 26 -66 31 -44C14 -36 -14 -36 -31 -44C-26 -66 -16 -87 0 -104Z', RED, { lift: 2.6 }),
  sheet('M-34.6 26C-14 33 14 33 34.6 26C33.6 34 32 41 30 46C12 52 -12 52 -30 46C-32 41 -33.6 34 -34.6 26Z', TEAL, { lift: 2 }),
  sheet('M20 -60C27 -40 29 -8 27 20C24 -6 22 -34 14 -52Z', ['#e3d3b4', '#d9c6a2'], { lift: 0.6, shadow: 0, rim: 0.2 }),
  sheet(disc(0, 0, 27), STEEL, { lift: 3.4 }),
  sheet(disc(0, 0, 22), ['#bfe0ee', '#7cb4d0'], { lift: 1.2 }),
  sheet(Array.from({ length: 8 }, (_, k) => disc(Math.cos(k * 0.785 + 0.4) * 24.5, Math.sin(k * 0.785 + 0.4) * 24.5, 1.5)), '#8a9bab', { lift: 0.4, shadow: 0 }),
];
const rocketFront = () => [sheet(ell(-9, -13, 6, 3.2), '#ffffff', { lift: 0.4, shadow: 0, rim: 0 }), sheet('M-4 18C-5 38 -4 62 0 84C4 62 5 38 4 18C2 28 -2 28 -4 18Z', ['#ef7a5f', '#c94a3b'], { lift: 3 })];

/* The launch site: x = 450 is the chain, y = 0 is 26 above the first link's middle. ------ */

const LAND = 900;
function site() {
  const x = (still) => still + 235;
  return [
    row(LAND, 100, 100, 30, 300, 4, ['#9cc49a', '#7dab82'], { lift: 5 }),
    // The control tower and a dish.
    sheet(polygon([[x(318), 124], [x(342), 124], [x(338), 60], [x(322), 60]]), CREAM, { lift: 4 }),
    sheet(polygon([[x(308), 62], [x(352), 62], [x(358), 40], [x(302), 40]]), ['#7cc3d0', '#4c94a8'], { lift: 3 }),
    sheet(rr(x(300), 33, 60, 9, 4), RED, { lift: 2.4 }),
    line(`M${x(330)} 33L${x(330)} 16`, '#6b7788', 2),
    sheet(disc(x(330), 14, 3.4), RED, { lift: 1 }),
    sheet(polygon([[x(371), 124], [x(383), 124], [x(379), 94], [x(375), 94]]), STEEL, { lift: 2.4 }),
    sheet(`M${x(356)} 82C${x(362)} 104 ${x(388)} 108 ${x(400)} 94Z`, CREAM, { lift: 3 }),
    row(LAND, 128, 100, 18, 300, 8, ['#78ab6c', '#5b9058'], { lift: 6 }),
  ];
}
const pad = () => [
  sheet('M8 26C78 4 288 4 368 26L390 70L-10 70Z', ['#c9c7c0', '#9d9a94'], { lift: 7 }),
  sheet('M18 26C98 12 268 12 356 26C268 38 98 38 18 26Z', ['#e4e1d8', '#c9c5ba'], { lift: 1.6 }),
];
function gantry() {
  const x = 24;
  return [
    sheet([rr(x - 10, 22, 6, 238, 2), rr(x + 18, 22, 6, 238, 2)], RED, { lift: 3 }),
    line(Array.from({ length: 7 }, (_, i) => `M${x - 7} ${30 + i * 34}L${x + 21} ${64 + i * 34}M${x + 21} ${30 + i * 34}L${x - 7} ${64 + i * 34}`).join(''), '#a53f33', 2.6),
    sheet([rr(x - 14, 18, 44, 8, 2), rr(x - 10, 122, 34, 6, 2)], RED, { lift: 3 }),
    sheet([rr(x + 20, 126, 30, 8, 3), rr(x + 20, 186, 24, 8, 3)], ['#f0a92e', '#cc8420'], { lift: 3 }),
    sheet(disc(x + 7, 10, 5), ['#fff3a8', '#ffcf4e'], { lift: 1.6 }),
  ];
}
const hook = () => [sheet(rr(6, 22, 52, 18, 8), ['#8f8a7c', '#6f6b60'], { lift: 4 }), sheet(rr(23, 6, 18, 26, 9) + rr(28, 12, 8, 14, 4, true), STEEL, { lift: 2 })];
function lawn() {
  const rnd = random(3);
  const barrier = (x) =>
    place(
      [
        sheet([rr(8, 0, 5, 34, 1), rr(59, 0, 5, 34, 1)], '#8c98a8', { lift: 2 }),
        sheet(rr(0, 4, 72, 14, 3), CREAM, { lift: 3 }),
        sheet([0, 1, 2].map((i) => polygon([[8 + i * 22, 4], [19 + i * 22, 4], [13 + i * 22, 18], [2 + i * 22, 18]])), RED, { lift: 0.8, shadow: 0.1 }),
      ],
      x,
      28,
    );
  return [
    row(LAND, 18, 90, 18, 120, 9, ['#5a9d50', '#438243'], { lift: 7 }),
    ...Array.from({ length: 9 }, (_, i) => barrier(14 + i * 100)),
    row(LAND, 72, 90, 14, 120, 1, ['#4c8f48', '#34713b'], { lift: 6 }),
    sheet(Array.from({ length: 130 }, (_, i) => leaf(8 + i * 6.8 + rnd() * 4, 84 + rnd() * 22, 16 + rnd() * 10, 4, -1.57 + (rnd() - 0.5) * 0.7)), ['#6fb35a', '#4a8f49'], { lift: 2 }),
  ];
}

/* The air: four cut bands, each over the one above it, and its clouds. -------------------- */

const AIR = 660;
const band = (step, height, colour, seed) => ({ width: AIR, height: 100, tile: 'x', backdrop: true, draw: () => [row(AIR, 66, step, height, 120, seed, colour, { lift: 6, grain: 0.05 })] });
const clouds = () => [[91, 35, 30, 12, ['#dfe4fa', '#c0c8ec']], [467, 60, 26, 15, ['#dfe4fa', '#c0c8ec']], [66, 255, 44, 3], [424, 215, 40, 9], [600, 235, 34, 14], [250, 285, 30, 6]].map(([x, y, s, seed, c]) => puff(x, y, s, seed, c ?? ['#ffffff', '#e6e8f0'], 5));

/* Out in space ------------------------------------------------------------------------------ */

const moon = () => [
  sheet(disc(98, 98, 92), ['#f0ead8', '#c2bcae'], { lift: 5 }),
  clip('moon', disc(98, 98, 92), [sheet([disc(52, 72, 15), disc(78, 130, 20), disc(44, 116, 8), disc(98, 58, 11), disc(66, 40, 6), disc(132, 96, 14), disc(126, 144, 9)], ['#a9a398', '#cfc9ba'], { lift: 0.8, shadow: 0, rim: 0.2, shade: 0.5 })]),
];
const BELT = 780;
const belt = () => {
  const rnd = random(21);
  return Array.from({ length: 21 }, (_, i) => {
    const r = [17, 9, 26, 12, 20, 8, 14][i % 7];
    return asteroid(34 + i * 35.5 + rnd() * 8, 34 + ((i * 67) % 118) + rnd() * 10, r, i + 1);
  }).flat();
};
function ufo() {
  return [
    glow('beam', 85, 96, 66, '#b7ff9e', 0.4),
    place(
      [
        sheet(ell(0, -10, 26, 25), ['#d6f7f2', '#8fd3d0'], { lift: 3 }),
        sheet(ell(0, -6, 11, 13), ['#a5dc72', '#6cae4a'], { lift: 1.6 }),
        sheet([disc(-4.5, -9, 3.4), disc(4.5, -9, 3.4)], '#ffffff', { lift: 0.6, shadow: 0.1 }),
        sheet([disc(-4, -8.6, 1.6), disc(5, -8.6, 1.6)], '#1d2430', { lift: 0.1, shadow: 0 }),
        line('M-3 -1C-1 1 1 1 3 -1', '#2f5a2a', 1.4),
        line('M-5 -18L-8 -26M5 -18L8 -26', '#6cae4a', 1.8),
        sheet('M-60 6C-44 -8 44 -8 60 6C48 24 -48 24 -60 6Z', ['#c79be8', '#8a5fc0'], { lift: 5 }),
        sheet('M-46 3C-30 -5 30 -5 46 3C30 9 -30 9 -46 3Z', ['#e6cbfa', '#b48ade'], { lift: 1.6 }),
        sheet([disc(-38, 10, 4), disc(-19, 14, 4), disc(0, 15.5, 4), disc(19, 14, 4), disc(38, 10, 4)], ['#fff3a8', '#ffcf4e'], { lift: 1.4 }),
      ],
      85,
      58,
      0.84,
      1,
      -8,
    ),
  ];
}

/* The new planet: its top at (260, 60) here, 240 to its middle. -------------------------------- */

const R = 240;
const CX = 260;
const CY = 300;
const topAt = (x) => CY - Math.sqrt(R * R - (x - CX) ** 2);
/** Something growing on its edge, leaning out from the middle. */
const growing = (x, parts, s = 1) => place(parts, x, topAt(x) + 5, s, 1, (Math.asin((x - CX) / R) * 180) / Math.PI);
const bulb = (h, colour) => [
  sheet(`M-3 6C-6 ${-h * 0.4} 4 ${-h * 0.6} -2 ${-h}L4 ${-h}C10 ${-h * 0.6} 0 ${-h * 0.4} 4 6Z`, TEAL, { lift: 2.4 }),
  sheet(disc(1, -h - 8, 13), colour, { lift: 3.4 }),
  sheet([disc(-3, -h - 12, 3), disc(6, -h - 5, 2.4), disc(-4, -h - 2, 2)], '#fff6d6', { lift: 0.6, shadow: 0.1 }),
];
const PINK = ['#ff9ec6', '#dd6a9c'];
const ORANGE = ['#ffc46b', '#ee9238'];
function world() {
  const d = disc(CX, CY, R);
  const land = (x, y, rx, ry, seed) => {
    const rnd = random(seed);
    return smooth(Array.from({ length: 12 }, (_, k) => {
      const far = 0.8 + rnd() * 0.35;
      return [CX + x + Math.cos(k * 0.5236) * rx * far, CY + y + Math.sin(k * 0.5236) * ry * far];
    }));
  };
  return [
    growing(CX - 146, bulb(44, PINK)),
    growing(CX - 116, bulb(26, ORANGE)),
    growing(CX + 156, bulb(48, ORANGE)),
    growing(CX + 127, bulb(28, PINK)),
    sheet(d, ['#7fd6b4', '#3f9f97', '#2c7f86'], { lift: 8 }),
    clip('world', d, [
      sheet([land(-112, -92, 70, 30, 3), land(118, -112, 64, 34, 4), land(-78, 22, 92, 36, 6), land(118, 10, 72, 32, 9), land(-10, 150, 100, 32, 12)], ['#a8e8bf', '#74c7a4'], { lift: 3 }),
      sheet([land(-118, -88, 38, 14, 5), land(122, -108, 34, 17, 2), land(-68, 26, 50, 17, 8), land(0, 153, 50, 13, 10)], ['#cdf3c8', '#9fdcb0'], { lift: 2 }),
      sheet([ell(CX - 48, CY - 172, 24, 8), ell(CX + 62, CY - 52, 24, 9), ell(CX - 134, CY - 30, 18, 7), ell(CX + 58, CY - 192, 14, 5), ell(CX - 30, CY - 52, 16, 6)], ['#2f8a88', '#56b3a2'], { lift: 0.8, shadow: 0, rim: 0.2, shade: 0.5 }),
      row(550, CY + 74, 110, 24, 600, 3, ['#b18be0', '#8a63c0'], { lift: 6 }),
    ]),
  ];
}
const alien = (paper, wave = 1) => [
  sheet('M-13 2C-15 -16 -12 -30 0 -30C12 -30 15 -16 13 2C8 5 4 0 0 3C-4 0 -8 5 -13 2Z', paper, { lift: 3 }),
  line(`M${12 * wave} -14C${20 * wave} -18 ${22 * wave} -26 ${20 * wave} -34M${-12 * wave} -12C${-17 * wave} -8 ${-18 * wave} -4 ${-17 * wave} 0`, paper[1], 4.4),
  line('M-5 -29L-8 -40M5 -29L8 -40', paper[1], 2.2),
  sheet([disc(-8, -41, 3), disc(8, -41, 3)], '#ffd25e', { lift: 1 }),
  sheet([disc(-5, -19, 4.4), disc(5, -19, 4.4)], '#fff', { lift: 0.8, shadow: 0.1 }),
  sheet([disc(-4.4, -18.6, 2.1), disc(4.4, -18.6, 2.1)], '#1d2430', { lift: 0.1, shadow: 0 }),
  line('M-4 -10C-1 -7 1 -7 4 -10', '#1d2430', 1.7),
];
const DUST = ['#eafaf0', '#bfe6d2'];

/* Zoomed out ------------------------------------------------------------------------------------ */

/** The Earth's curve: the air's bands, each a wider circle. */
const wideEarth = () => [['#36398a', 0], ['#4a68b8', 34], ['#74a9d6', 66], ['#b9dde2', 96]].map(([colour, y]) => sheet(`M0 260C240 ${y + 6} 420 ${y + 8} 600 ${y + 8}C780 ${y + 8} 960 ${y + 6} 1200 260Z`, colour, { lift: 6, shadow: 0.26, grain: 0.06 }));
const WIDE = 1000;
const wideSpace = () => {
  const rnd = random(8);
  return [
    ...planet('far-saturn', 390, 214, 34, ['#ef9f76', '#c9604f'], [[0.22, 0.14, '#f8c79a'], [0.5, 0.12, '#b84c4a'], [0.72, 0.1, '#f6b487']], ['#f4d9a0', '#c99a5c']),
    ...planet('far-moon', 640, 330, 30, ['#f0ead8', '#c2bcae']),
    ...planet('far-blue', 860, 150, 22, ['#8fc7e8', '#4f8fc0'], [[0.3, 0.14, '#cfeaf6']], ['#e9ddff', '#a892d8']),
    ...planet('far-pink', 130, 320, 16, ['#f3b4b8', '#d9788c'], [[0.4, 0.16, '#fbdcd8']]),
    // The belt, right across.
    ...Array.from({ length: 30 }, (_, i) => asteroid(16 + i * 33.4, 66 + Math.sin((i / 30) * Math.PI * 2) * 16 + (rnd() - 0.5) * 38, 4 + rnd() * 8, i + 40)).flat(),
  ];
};

export const PICTURES = {
  // Three views tall: hardly changing, for the air is cut bands of its own.
  sky: skyPicture(1200, [[0, '#1a1747'], [0.3, '#30266a'], [0.42, '#1a1747'], [0.7, '#231f5c'], [1, '#1d1c50']]),
  stars: { width: 420, height: 520, tile: 'xy', draw: () => starTile(420, 520, 17, 11) },
  'air-1': band(110, 46, '#36398a', 2),
  'air-2': band(110, 42, '#4a68b8', 5),
  'air-3': band(132, 38, '#74a9d6', 7),
  'air-4': { width: AIR, height: 360, tile: 'x', backdrop: true, draw: () => [row(AIR, 50, 110, 34, 380, 3, ['#b9dde2', '#f9e6c0'], { lift: 6, grain: 0.05 })] },
  clouds: { width: AIR, height: 320, tile: 'x', backdrop: true, draw: clouds },
  site: { width: LAND, height: 260, tile: 'x', backdrop: true, draw: site },
  gantry: { width: 78, height: 266, draw: gantry },
  pad: { width: 420, height: 90, draw: pad },
  hook: { width: 64, height: 48, draw: hook },
  lawn: { width: LAND, height: 110, tile: 'x', backdrop: true, draw: lawn },
  steam: { width: 130, height: 40, draw: () => [puff(24, 24, 16, 21), puff(106, 26, 18, 23)] },
  'link-read': bigLink(LINKS.read, true),
  'link-space': bigLink(LINKS.space, false),
  'chain-read': smallLinks(LINKS.read),
  'chain-space': smallLinks(LINKS.space),
  clasp: { width: 34, height: 50, draw: () => [sheet(rr(6, 6, 22, 36, 11) + rr(12, 13, 10, 22, 5, true), GOLD, { lift: 3.2, rim: 0.7 })] },
  moon: { width: 196, height: 200, backdrop: true, draw: moon },
  saturn: { width: 250, height: 160, backdrop: true, draw: () => planet('saturn', 125, 76, 62, ['#ef9f76', '#c9604f'], [[0.22, 0.14, '#f8c79a'], [0.5, 0.12, '#b84c4a'], [0.72, 0.1, '#f6b487']], ['#f4d9a0', '#c99a5c']) },
  'planet-blue': { width: 136, height: 90, draw: () => planet('blue', 68, 43, 34, ['#8fc7e8', '#4f8fc0'], [[0.3, 0.14, '#cfeaf6'], [0.62, 0.12, '#3f7db0']], ['#e9ddff', '#a892d8']) },
  'planet-pink': { width: 48, height: 48, draw: () => planet('pink', 23, 22, 17, ['#f3b4b8', '#d9788c'], [[0.4, 0.16, '#fbdcd8']]) },
  belt: { width: BELT, height: 200, tile: 'x', backdrop: true, draw: belt },
  ufo: { width: 170, height: 166, draw: ufo },
  ...SHOOTING,
  birds: { width: 80, height: 60, draw: () => [bird(26, 24, 0.34, -1), bird(56, 48, 0.24, -1)] },
  world: { width: 520, height: 560, draw: world },
  'world-glow': { width: 600, height: 600, soft: true, draw: () => [glow('halo', 300, 300, 296, '#8ff0d8', 0.6)] },
  'alien-green': { width: 72, height: 72, draw: () => [place(alien(['#c8f07a', '#86b84a']), 32, 60, 1.05, 1, 15)] },
  'alien-pink': { width: 60, height: 64, draw: () => [place(alien(['#ffb3d1', '#d9709e'], -1), 24, 52, 0.86, 1, 26)] },
  dust: { width: 176, height: 40, draw: () => [puff(26, 24, 20, 31, DUST), puff(150, 26, 18, 33, DUST)] },
  rocket: { width: 134, height: 206, draw: () => [place(rocketBack(), 66, 110)] },
  'rocket-front': { width: 40, height: 114, draw: () => [place(rocketFront(), 20, 22)] },
  flame: { width: 64, height: 100, draw: () => [place(flame(), 32, -54)] },
  'close-asteroid': { width: 280, height: 240, blur: 6, soft: true, draw: () => asteroid(140, 120, 92, 44, ['#a48fb8', '#6b5888']) },
  'wide-earth': { width: 1200, height: 260, backdrop: true, draw: wideEarth },
  'wide-space': { width: WIDE, height: 380, tile: 'x', backdrop: true, draw: wideSpace },
};
