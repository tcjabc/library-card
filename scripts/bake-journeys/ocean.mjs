/**
 * Ocean Deep in cut paper: a research vessel, an anchor chain down through the sea, and the submersible beside it.
 * Sizes are CSS px; where each picture goes is in src/screens/journeys/paper/ocean/scene.ts.
 */
import { random, sheet } from './paper.mjs';
import { around, bigLink, ell, glow, LINKS, place, puff, raw, row, rr, skyPicture, smallLinks, sunPicture } from './parts.mjs';
import { disc, hills, leaf, polygon, smooth } from './shapes.mjs';

const line = (d, colour, width, opacity = 1) => raw(`<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-opacity="${opacity}"/>`);
const YELLOW = ['#ffd25e', '#eda62f'];
const RED = ['#e2604a', '#bf4236'];
const STEEL = ['#cfe0e0', '#93adb1'];
const CREAM = ['#fff6e0', '#ead8b0'];
const GLASS = ['#7cc3d0', '#4c94a8'];
const INK = '#0c1a2c';

/* The submersible, 128 wide round (0, 0), facing right; its window is at (6, -2). ------ */

const subBack = () => [
  sheet([rr(-70, -22, 9, 20, 4), rr(-70, 4, 9, 20, 4)], STEEL, { lift: 2 }),
  sheet(rr(-66, -5, 18, 10, 4), ['#8d6a3a', '#6b4d28'], { lift: 2 }),
  sheet(polygon([[-52, -8], [-66, -30], [-50, -30], [-32, -16]]), RED, { lift: 2.4 }),
  sheet(polygon([[-52, 8], [-66, 30], [-50, 30], [-32, 16]]), RED, { lift: 2.4 }),
  sheet([rr(-34, 44, 74, 7, 3), rr(-22, 32, 6, 16, 2), rr(22, 32, 6, 16, 2)], ['#7d959a', '#576d74'], { lift: 2.6 }),
  sheet(rr(-14, -56, 34, 24, 8), RED, { lift: 3 }),
  sheet(rr(-18, -60, 42, 8, 4), ['#c9503f', '#a03a30'], { lift: 2 }),
  sheet(rr(-10, -68, 5, 10, 2), STEEL, { lift: 1 }),
  sheet(ell(0, 0, 58, 39), YELLOW, { lift: 6 }),
  sheet('M-57 6C-52 26 -28 39 0 39C28 39 52 26 57 6C34 18 -34 18 -57 6Z', ['#f0a73a', '#d0822a'], { lift: 1.6 }),
  sheet('M-44 -20C-32 -33 -14 -37 4 -36C-10 -32 -28 -26 -38 -14Z', ['#ffe08a', '#f6bf4b'], { lift: 1, shadow: 0.15 }),
  sheet([disc(-42, 3, 3), disc(-33, 20, 3), disc(-34, -15, 3), disc(44, 15, 2.6)], '#fff1c4', { lift: 0.8 }),
  sheet(disc(6, -2, 30), STEEL, { lift: 3.4 }),
  sheet(disc(6, -2, 25), ['#bfe9ee', '#7cc3d0'], { lift: 1.2 }),
];
const subFront = () => [
  sheet(ell(-8, -13, 7, 3.6), '#ffffff', { lift: 0.4, shadow: 0, rim: 0 }),
  sheet(polygon([[52, -10], [66, -15], [66, 5], [52, 1]]), STEEL, { lift: 2.4 }),
  sheet(rr(64, -14, 5, 18, 2.4), '#fff3b8', { lift: 1 }),
];
function bubbles() {
  const rnd = random(9);
  return [sheet(Array.from({ length: 5 }, (_, i) => disc(20 + (rnd() - 0.5) * 22, 78 - i * 15 - rnd() * 6, 2 + rnd() * 3.6)), ['#eafbfb', '#b9e2e6'], { lift: 1.6 })];
}

/* What lives in the sea ------------------------------------------------------------ */

function dolphin(x, y, s, turn) {
  const c = ['#6d9cc0', '#477196'];
  return place(
    [
      sheet('M-52 6C-66 -2 -80 -14 -86 -10C-82 0 -76 6 -70 10C-78 16 -84 26 -80 28C-68 28 -58 18 -50 12Z', c, { lift: 3 }),
      sheet('M-6 -19C-14 -34 -24 -40 -32 -40C-26 -30 -26 -20 -24 -12Z', c, { lift: 2 }),
      sheet('M-56 8C-40 -14 -8 -26 22 -20C34 -18 42 -10 46 -5L64 -1C68 1 67 6 62 7L44 9C34 18 14 20 -10 17C-28 15 -44 13 -56 8Z', c, { lift: 4 }),
      sheet('M44 8C30 17 10 19 -12 16C-26 14 -36 12 -46 9C-20 9 8 11 26 5C34 3 40 4 44 8Z', ['#eaf4f4', '#c6dbe0'], { lift: 1.2, shadow: 0.2 }),
      sheet('M6 9C2 22 -6 32 -16 34C-16 24 -14 14 -10 8Z', c, { lift: 2.6 }),
      sheet(disc(32, -7, 2.6), '#1c2430', { lift: 0.3, shadow: 0 }),
      line('M46 3C52 4 58 4 62 4', '#2f5474', 1.4, 0.7),
    ],
    x,
    y,
    s,
    -1,
    turn,
  );
}
function turtle(x, y, s) {
  const skin = ['#a9c76a', '#7fa24a'];
  return place(
    [
      sheet('M14 8C24 24 26 42 16 52C6 42 -2 26 0 12Z', skin, { lift: 3 }),
      sheet('M-28 8C-40 14 -48 24 -48 30C-36 32 -24 24 -18 14Z', skin, { lift: 2 }),
      sheet('M34 -4C40 -18 58 -18 62 -7C64 4 52 10 36 8Z', skin, { lift: 3 }),
      sheet('M-44 6C-38 -22 -10 -34 14 -26C32 -20 40 -6 40 8C16 16 -22 16 -44 6Z', ['#3f8a66', '#2b6549'], { lift: 4 }),
      sheet([smooth([[-26, -6], [-18, -18], [-8, -16], [-8, -2], [-18, 2]]), smooth([[-2, -18], [10, -20], [16, -10], [8, -2], [-2, -6]]), smooth([[20, -14], [30, -8], [30, 2], [20, 0]])], ['#6fb58a', '#4c936c'], { lift: 1.2 }),
      sheet('M-46 5C-20 15 16 15 42 7C40 14 20 20 -2 20C-24 20 -40 14 -46 5Z', ['#e9dca4', '#cdb873'], { lift: 1.6 }),
      sheet(disc(52, -7, 2.4), '#1c2430', { lift: 0.3, shadow: 0 }),
    ],
    x,
    y,
    s,
    -1,
    8,
  );
}
/** A glowing jellyfish: 176 x 176, its light fading out before the edges. */
const jelly = ([a, b, light]) => ({
  width: 176,
  height: 176,
  draw: () => [
    glow('light', 88, 82, 82, light, 0.6),
    place(
      [
        ...[-24, -12, 0, 12, 24].map((t, i) => sheet(`M${t - 3} 4C${t - 9} 30 ${t + 8} 44 ${t - 2} ${72 + (i % 2) * 18}C${t + 12} 48 ${t - 3} 30 ${t + 4} 4Z`, [a, b], { lift: 1.6, shadow: 0.2 })),
        sheet('M-9 4C-18 24 -2 36 -8 54C6 38 -2 26 4 4Z', ['#fff4f4', a], { lift: 1.6, shadow: 0.2 }),
        sheet('M-38 8C-40 -26 -20 -42 0 -42C20 -42 40 -26 38 8C32 2 26 2 20 8C14 2 7 2 0 8C-7 2 -14 2 -20 8C-26 2 -32 2 -38 8Z', [a, b], { lift: 4 }),
        sheet('M-25 -8C-24 -24 -12 -33 2 -33C-8 -27 -15 -18 -17 -6Z', '#fffafa', { lift: 0.8, shadow: 0.1 }),
        sheet([disc(8, -16, 4), disc(20, -8, 3), disc(-4, -10, 3)], '#fff2dc', { lift: 0.6, shadow: 0.1 }),
      ],
      88,
      72,
      0.84,
    ),
  ],
});
function squid() {
  const c = ['#f08a6a', '#c8573f'];
  return [
    glow('light', 96, 70, 68, '#ffb08c', 0.4),
    place(
      [
        ...[-14, -8, -2, 4, 10, 16].map((t, i) =>
          sheet(`M26 ${t - 3}C50 ${t - 10 + i} 62 ${t + 10 - i * 2} ${88 + (i % 3) * 10} ${t + (i - 2) * 5}C64 ${t + 16 - i * 2} 48 ${t} 26 ${t + 3}Z`, c, { lift: 2, shadow: 0.3 }),
        ),
        sheet('M-64 0C-72 -20 -54 -34 -36 -26L-30 26C-52 34 -72 20 -64 0Z', ['#f8a583', '#dc6d50'], { lift: 2.6 }),
        sheet('M-72 0C-46 -24 -10 -24 18 -16C30 -12 32 12 18 17C-10 25 -46 24 -72 0Z', c, { lift: 4 }),
        sheet([disc(-34, -5, 3), disc(-20, 6, 3.4), disc(-14, -9, 2.6), disc(-42, 5, 2.4)], '#ffd9b0', { lift: 0.6, shadow: 0.1 }),
        sheet(disc(14, 0, 8), '#fff6e0', { lift: 1.4 }),
        sheet(disc(16, 0, 4), '#24182a', { lift: 0.3, shadow: 0 }),
      ],
      84,
      72,
      0.8,
      1,
      -10,
    ),
  ];
}
const fish = (x, y, s, c) =>
  place(
    [
      sheet('M-14 0L-26 -9L-23 0L-26 9Z', c, { lift: 1.6 }),
      sheet('M-17 0C-8 -13 10 -12 19 0C10 12 -8 13 -17 0Z', c, { lift: 2.4 }),
      sheet('M2 -9C5 -4 5 4 2 9L-3 9C0 3 0 -3 -3 -9Z', '#fff4dc', { lift: 0.5, shadow: 0.1 }),
      sheet(disc(11, -2, 1.7), '#1c2430', { lift: 0.2, shadow: 0 }),
    ],
    x,
    y,
    s,
  );
const shoal = (c) => ({ width: 110, height: 76, draw: () => [[26, 18], [52, 38], [20, 50], [56, 64], [86, 24]].map(([x, y]) => fish(x, y, 0.62, c)) });
const GOLD = ['#ffe08a', '#eebc4c'];

/** A frond of kelp up from (x, y); `lean` is how far it wanders. */
function kelp(x, y, h, seed, colour = ['#5fa05a', '#2f6b4c'], lean = 10) {
  const rnd = random(seed);
  const n = Math.round(h / 17);
  const sway = (t) => Math.sin(t * 5 + seed) * lean * t;
  const stalk = Array.from({ length: 14 }, (_, i) => [x + sway(i / 13), y - (h * i) / 13]);
  const leaves = Array.from({ length: n }, (_, k) => {
    const t = (k + 1) / n;
    return leaf(x + sway(t), y - h * t, 24 + rnd() * 12, 10, -Math.PI / 2 + (k % 2 ? -1 : 1) * (0.62 + rnd() * 0.25));
  });
  return sheet([polygon([...stalk.map(([a, b]) => [a - 2.2, b]), ...stalk.reverse().map(([a, b]) => [a + 2.2, b])]), ...leaves, leaf(x + sway(1), y - h, 28, 10, -1.6)], colour, { lift: 3.2 });
}
const DEEP_KELP = [['#4f9c70', '#235c50'], ['#69b079', '#2f7058']];
const coral = (x, y, s, c) =>
  place([sheet('M-4 0C-8 -20 -26 -24 -26 -42C-20 -44 -16 -40 -14 -32C-10 -26 -6 -26 -4 -30C-8 -46 -4 -62 2 -66C8 -60 6 -46 6 -34C10 -30 14 -36 16 -46C22 -50 28 -46 26 -40C24 -24 8 -20 6 0Z', c, { lift: 3 })], x, y, s);

/* The surface ----------------------------------------------------------------------- */

const SEA = 800;
/** The vessel, from the still: its hull's middle at (150, 134) here, its crane's tip at (12, 24). */
function vessel() {
  const [x, y] = [190, 226];
  return [
    place(
      [
        sheet(rr(x + 78, y - 128, 4, 60, 2), STEEL, { lift: 2 }),
        sheet(polygon([[x + 82, y - 126], [x + 108, y - 117], [x + 82, y - 108]]), RED, { lift: 2 }),
        sheet(rr(x - 8, y - 62, 112, 42, 6), CREAM, { lift: 4 }),
        sheet(rr(x + 10, y - 94, 70, 36, 6), ['#ffffff', '#e6e0cc'], { lift: 4 }),
        sheet(rr(x + 4, y - 100, 82, 9, 4), RED, { lift: 2.4 }),
        sheet([18, 38, 58].map((d) => rr(x + d, y - 84, 14, 14, 3)), GLASS, { lift: 1 }),
        sheet([10, 34, 58, 82].map((d) => disc(x + d, y - 41, 6.5)), GLASS, { lift: 1 }),
        // The crane that lowers the submersible.
        sheet(polygon([[x - 46, y - 20], [x - 36, y - 20], [x - 92, y - 112], [x - 100, y - 106]]), ['#f0a92e', '#cc8420'], { lift: 3 }),
        sheet(polygon([[x - 44, y - 20], [x - 28, y - 20], [x - 30, y - 56], [x - 38, y - 56]]), ['#c98a2a', '#9d681d'], { lift: 2.4 }),
        line(`M${x - 96} ${y - 108}L${x - 34} ${y - 54}`, '#6b4d28', 1.6),
        sheet(`M${x - 84} ${y - 24}L${x + 176} ${y - 30}C${x + 168} ${y + 10} ${x + 150} ${y + 40} ${x + 128} ${y + 48}L${x - 56} ${y + 48}C${x - 72} ${y + 30} ${x - 82} ${y + 4} ${x - 84} ${y - 24}Z`, ['#3f7fb5', '#265680'], { lift: 6 }),
        sheet(`M${x - 83} ${y - 12}L${x + 173} ${y - 18}L${x + 170} ${y - 8}L${x - 81} ${y - 2}Z`, CREAM, { lift: 1.4 }),
        sheet(rr(206, y + 4, 18, 12, 5), ['#1f3f5e', '#152d45'], { lift: 1 }),
      ],
      -82,
      -92,
    ),
  ];
}
const cable = () => [line('M10 4L10 254', '#17324a', 2.6), line('M10 4L10 254', '#e8d3a0', 1.1), sheet(rr(4, 248, 12, 9, 3), STEEL, { lift: 2 })];
const rays = () => {
  const list = [[40, 100, 230, 380], [150, 200, 330, 430], [280, 330, 500, 620], [470, 540, 650, 760], [600, 640, 780, 870]];
  return [
    raw(
      around(SEA, (d) => list.map(([a, b, c, e]) => `<path d="M${a + d} 0L${b + d} 0L${e + d} 620L${c + d} 620Z" fill="url(#ray)"/>`)).join(''),
      '<linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset=".6" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
    ),
  ];
};

/* The rock ---------------------------------------------------------------------------- */

const WALL = 800;
const CAP = 240;
/**
 * The trench's left wall, repeating down every WALL px, `depth` out from the view's edge. `cap` is how it
 * starts: from nothing at the top to the full wall where the repeat takes over.
 */
function wall(seed, depth, wander, paper, lift, cap = false) {
  const rnd = random(seed);
  const n = 20;
  const step = WALL / n;
  const points = Array.from({ length: n }, () => [depth + (rnd() - 0.5) * wander, (rnd() - 0.5) * 12]);
  const cracks = Array.from({ length: 9 }, (_, i) => [2 + i * 2, 14 + rnd() * 10, 34 + rnd() * 20, 14 + rnd() * 16]);
  const at = (k) => {
    const [x, dy] = points[((k % n) + n) % n];
    const y = k * step + dy;
    // The cap's own place is just above the first repeat.
    const share = cap ? Math.min(1, Math.max(0, (y + CAP) / (CAP - 20))) : 1;
    return [x * Math.sqrt(share) * (cap ? 0.35 + 0.65 * share : 1), y];
  };
  const [from, to] = cap ? [Math.ceil((-CAP + 26) / step), 3] : [-3, n + 3];
  const dy = cap ? CAP : 0;
  const p = Array.from({ length: to - from + 1 }, (_, i) => at(from + i)).map(([x, y]) => [x, y + dy]);
  let d = cap ? `M-60 ${p[0][1] - 14}L${(p[0][0] * 0.5).toFixed(1)} ${(p[0][1] - 10).toFixed(1)}L${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}` : `M-60 ${p[0][1].toFixed(1)}L${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    const k = (b[1] - a[1]) * 0.35;
    d += `C${(a[0] + 4).toFixed(1)} ${(a[1] + k).toFixed(1)} ${(b[0] + 4).toFixed(1)} ${(b[1] - k).toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  }
  d += `L-60 ${p.at(-1)[1].toFixed(1)}Z`;
  const ink = cracks
    .map(([k, a, b, fall]) => {
      const [x, y] = at(k);
      return cap ? '' : `M${(x - a).toFixed(0)} ${y.toFixed(0)}L${(x - b).toFixed(0)} ${(y + fall).toFixed(0)}`;
    })
    .join('');
  return [sheet(d, paper, { lift, shadow: 0.36, ...(ink && { ink: { d: ink, colour: INK, width: 1.6, opacity: 0.3 } }) })];
}
// One colour each, so a repeat never shows where it starts.
const FAR = [97, 30, '#1f5078', 3];
const NEAR = [66, 36, '#214a72', 7];
const wallPictures = (name, seed, width, look, backdrop) => ({
  [`${name}-wall`]: { width, height: WALL, tile: 'y', draw: () => wall(seed, ...look), backdrop },
  [`${name}-cap`]: { width, height: CAP, draw: () => wall(seed, ...look, true), backdrop },
});

/** The side shelf, the only place above the seabed with kelp: from the view's left edge. */
const shelf = () => [
  kelp(14, 200, 150, 2),
  kelp(42, 200, 172, 5, ['#74b566', '#3f8258']),
  kelp(74, 202, 118, 8),
  sheet('M-40 196C0 186 60 188 112 194C130 198 130 216 112 224C92 236 70 242 52 262C36 278 10 286 -40 300Z', ['#4b7f97', '#2a5478'], { lift: 7, ink: { d: 'M10 216L46 224M62 210L96 214M4 250L30 246', colour: INK, width: 1.6, opacity: 0.3 } }),
  sheet('M-40 194C10 184 70 186 116 195C90 204 20 206 -40 208Z', ['#e8cf98', '#c6a566'], { lift: 2 }),
  coral(98, 196, 0.5, ['#f58f7c', '#d65f57']),
];

/* The seabed ---------------------------------------------------------------------------- */

const BED = 900;
/** Rounded rock across the view with kelp on it: x = 450 is the chain. */
const seabedBack = () => {
  const list = [[261, 236, 190, 3], [293, 240, 136, 6], [603, 232, 210, 4], [573, 238, 160, 7], [120, 236, 170, 12], [150, 240, 120, 9], [770, 234, 180, 14], [800, 240, 130, 17], [30, 240, 150, 21]];
  return [row(BED, 222, 90, 18, 320, 3, ['#3a6489', '#284a72'], { lift: 6 }), ...list.map(([x, y, h, seed], i) => kelp(x, y, h, seed, DEEP_KELP[i % 2]))];
};
const star = (x, y, s, c) =>
  place([sheet(smooth(Array.from({ length: 10 }, (_, k) => [Math.cos(k * 0.628 - 1.57) * (k % 2 ? 7 : 16), Math.sin(k * 0.628 - 1.57) * (k % 2 ? 7 : 16)])), c, { lift: 2.4 })], x, y, s, 1, 14);
const PINK = ['#ffc4d8', '#ee86ae', '#ff9ec6'];
const seabed = () => [
  row(BED, 26, 150, 16, 230, 8, ['#d9c08a', '#a98a5c', '#7f6a55'], { lift: 7 }),
  star(291, 116, 0.9, ['#ff9a76', '#dd6148']),
  star(471, 134, 0.6, ['#ffc4d8', '#e483a8']),
  star(740, 92, 0.8, ['#ff9a76', '#dd6148']),
  coral(610, 142, 0.8, ['#f58f7c', '#c9524f']),
  coral(252, 144, 0.62, ['#c39bf0', '#8d68c4']),
  coral(90, 120, 0.8, ['#f58f7c', '#c9524f']),
  coral(840, 140, 0.7, ['#c39bf0', '#8d68c4']),
  sheet(smooth([[352, 142], [362, 120], [390, 116], [410, 130], [416, 146]]), ['#7f97a6', '#556c80'], { lift: 4 }),
  sheet(smooth([[150, 112], [164, 84], [200, 80], [224, 98], [230, 116]]), ['#7f97a6', '#556c80'], { lift: 4 }),
];
/** The anchor at the end of the chain, its ring's middle at (110, 24), a little tilted. */
function anchor() {
  const A = ['#9db4bb', '#5d7885'];
  return [
    place(
      [
        sheet(disc(0, 0, 15) + ell(0, 0, 8, 8, true), A, { lift: 3.4 }),
        sheet(rr(-34, 24, 68, 12, 6), A, { lift: 3.4 }),
        sheet([disc(-34, 30, 8), disc(34, 30, 8)], A, { lift: 2.4 }),
        sheet(rr(-7, 12, 14, 240, 5), A, { lift: 4 }),
        sheet('M-92 142L-76 176C-56 214 -26 232 0 238C26 232 56 214 76 176L92 142L98 190L84 184C64 230 30 258 0 266C-30 258 -64 230 -84 184L-98 190Z', A, { lift: 5 }),
        sheet('M-3 40L3 40L3 226L-3 226Z', '#c3d4d8', { lift: 0.8, shadow: 0.1 }),
      ],
      125,
      24,
      0.98,
      1,
      5,
    ),
  ];
}
/** The chest, open: its lock's middle at (64, 82). */
function chest() {
  const [cx, cy] = [64, 80];
  return [
    sheet(`M${cx - 46} ${cy - 14}L${cx - 52} ${cy - 44}C${cx - 46} ${cy - 72} ${cx + 36} ${cy - 72} ${cx + 42} ${cy - 44}L${cx + 44} ${cy - 14}Z`, ['#8d5230', '#693a22'], { lift: 5 }),
    sheet([[-32, -14], [-20, -20], [-8, -17], [4, -22], [16, -17], [28, -14], [-26, -8], [10, -9], [-2, -10], [22, -7]].map(([a, b]) => disc(cx + a, cy + b, 9)), ['#ffe27a', '#eeb033'], { lift: 2.2 }),
    sheet(polygon([[cx - 14, cy - 34], [cx - 6, cy - 27], [cx - 14, cy - 18], [cx - 22, cy - 27]]), ['#ff9ec0', '#d85b8a'], { lift: 2 }),
    sheet(polygon([[cx + 14, cy - 36], [cx + 22, cy - 28], [cx + 14, cy - 19], [cx + 6, cy - 28]]), ['#9ff0e6', '#46b5b8'], { lift: 2 }),
    sheet(rr(cx - 46, cy - 8, 92, 44, 5), ['#b9713e', '#83482a'], { lift: 5, ink: { d: `M${cx - 44} ${cy + 8}L${cx + 44} ${cy + 8}M${cx - 44} ${cy + 22}L${cx + 44} ${cy + 22}`, colour: '#3c1f12', width: 1.4, opacity: 0.5 } }),
    sheet([rr(cx - 36, cy - 10, 9, 48, 2), rr(cx + 27, cy - 10, 9, 48, 2), rr(cx - 48, cy - 10, 96, 7, 3)], ['#f3cd77', '#c98f35'], { lift: 2 }),
    sheet(rr(cx - 8, cy - 6, 16, 18, 4), ['#ffe9a8', '#dca54a'], { lift: 2 }),
    sheet(disc(cx, cy + 2, 3), '#4a2415', { lift: 0.2, shadow: 0 }),
  ];
}
/** The lamp's light on the chest: from (12, 88), the chest's middle at (150, 128). */
const beam = () => [
  // Brightest round the chest, not over it.
  raw(
    '<circle cx="150" cy="112" r="104" fill="url(#gold)"/>',
    '<radialGradient id="gold"><stop offset="0" stop-color="#ffe08a" stop-opacity=".12"/><stop offset=".4" stop-color="#ffe08a" stop-opacity=".2"/><stop offset=".58" stop-color="#ffe08a" stop-opacity=".5"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>',
  ),
  raw(
    '<path d="M12 80L194 40L200 160L12 96Z" fill="url(#beam)" opacity=".5"/><path d="M12 84L170 70L176 144L12 94Z" fill="url(#beam)" opacity=".5"/>',
    '<linearGradient id="beam"><stop offset="0" stop-color="#fff6cc" stop-opacity=".8"/><stop offset="1" stop-color="#fff2b0" stop-opacity="0"/></linearGradient>',
  ),
];

/* Close, and far away -------------------------------------------------------------------- */

const closeShoal = () => [[90, 60, 2.6], [220, 130, 3], [90, 180, 2.4], [330, 60, 2.2], [330, 200, 2.6]].map(([x, y, s]) => fish(x, y, s, ['#ffb35c', '#ea7b3c']));
const closeRock = () => [sheet(smooth([[-40, 60], [60, 30], [130, 80], [170, 170], [150, 270], [90, 340], [-40, 370]]), ['#2b5a80', '#152c54'], { lift: 6 })];

const WIDE = 1000;
const wideRidge = () => [row(WIDE, 60, 125, 44, 260, 4, ['#245a82', '#183f68'], { lift: 4 }), row(WIDE, 128, 200, 52, 260, 9, ['#1d4a73', '#14305a'], { lift: 5 })];
/** One side of the trench far off: the same both sides, so it stands on either edge of the view. */
function wideWall() {
  const cut = (seed, top, foot, crown, paper, lift) => {
    const rnd = random(seed);
    const n = 12;
    const edge = (side) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        return [180 + side * (crown + (foot - crown) * t ** 0.8 + (rnd() - 0.5) * 16), top + (660 - top) * t];
      });
    return sheet(smooth([...edge(-1).reverse(), [180, top - 24], ...edge(1), [180, 760]]), paper, { lift });
  };
  return [cut(5, 60, 168, 46, ['#2d6a92', '#1b4470'], 5), cut(8, 210, 128, 30, ['#24587f', '#16335c'], 6)];
}

export const PICTURES = {
  // The air over the sea, standing well above the view for when it's zoomed out.
  air: skyPicture(1180, [[0, '#8fd0dc'], [0.78, '#8fd0dc'], [1, '#f6ecd0']]),
  // Three views deep: the sunlit water, the blue below it, and the dark at the bottom.
  sky: skyPicture(1200, [[0, '#4fb3bf'], [0.11, '#47aabb'], [0.2, '#2a86a6'], [0.33, '#1b5f8c'], [0.52, '#174a78'], [0.72, '#132c58'], [0.86, '#10264f'], [1, '#0d1b3d']]),
  sun: sunPicture(140),
  clouds: { width: SEA, height: 200, tile: 'x', backdrop: true, draw: () => [[537, 62, 44], [209, 168, 34], [40, 70, 40], [330, 40, 30], [690, 150, 40]].map(([x, y, s], i) => puff(x, y, s, 4 + i, undefined, 4)) },
  'swell-back': { width: SEA, height: 60, tile: 'x', draw: () => [row(SEA, 18, 40, 9, 40, 3, ['#7ccbcf', '#5bb4bf'], { lift: 3 })] },
  vessel: { width: 300, height: 200, draw: vessel },
  'swell-front': { width: SEA, height: 44, tile: 'x', draw: () => [sheet(hills(16, -160, SEA + 160, 50, 12, 34, SEA, 2), ['#a6e0dc', '#6cc3c8'], { lift: 4 })] },
  rays: { width: SEA, height: 620, tile: 'x', draw: rays, backdrop: true },
  ...wallPictures('far', 13, 136, FAR, true),
  ...wallPictures('near', 27, 120, NEAR, false),
  shelf: { width: 146, height: 320, draw: shelf },
  'link-read': bigLink(LINKS.read, true),
  'link-unread': bigLink(LINKS.unread, false),
  'link-deep': bigLink(LINKS.deep, false),
  'chain-read': smallLinks(LINKS.read),
  'chain-unread': smallLinks(LINKS.unread),
  'chain-deep': smallLinks(LINKS.deep),
  anchor: { width: 236, height: 300, draw: anchor },
  'seabed-back': { width: BED, height: 290, tile: 'x', draw: seabedBack, backdrop: true },
  seabed: { width: BED, height: 170, tile: 'x', draw: seabed, backdrop: true },
  chest: { width: 124, height: 128, draw: chest },
  beam: { width: 260, height: 220, draw: beam },
  sub: { width: 156, height: 134, draw: () => [place(subBack(), 78, 72, 1.02)] },
  'sub-front': { width: 96, height: 40, draw: () => [place(subFront(), 20, 22, 1.02)] },
  cable: { width: 20, height: 264, draw: cable },
  bubbles: { width: 40, height: 92, draw: bubbles },
  dolphins: { width: 150, height: 110, draw: () => [dolphin(62, 36, 0.62, 12), dolphin(98, 86, 0.46, 8)] },
  turtle: { width: 92, height: 74, draw: () => [turtle(48, 28, 0.64)] },
  'fish-gold': shoal(GOLD),
  'fish-orange': shoal(['#ffb35c', '#ea7b3c']),
  'jelly-pink': jelly(PINK),
  'jelly-aqua': jelly(['#b8fbf0', '#5fd0cc', '#7ff5e6']),
  'jelly-lilac': jelly(['#dccbff', '#a68be4', '#c0a6ff']),
  squid: { width: 180, height: 140, draw: squid },
  'close-fish': { width: 420, height: 260, draw: closeShoal, blur: 6, soft: true },
  'close-rock': { width: 220, height: 400, draw: closeRock, blur: 7, soft: true },
  'wide-ridge': { width: WIDE, height: 240, tile: 'x', draw: wideRidge, backdrop: true },
  'wide-wall': { width: 360, height: 640, draw: wideWall, backdrop: true },
};
