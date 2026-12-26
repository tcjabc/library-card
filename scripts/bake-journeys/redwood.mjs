/**
 * Redwood Tree in cut paper ("Storybook"): every picture the page moves, as SVG parts. Sizes are CSS
 * px. A picture that repeats (tile: 'x', 'y' or 'xy') is drawn past its edges with the same shapes
 * coming round again; bake.mjs joins the grain. Geometry shared with the page: STEP and TRUNK_X in
 * src/journeys/paperScene.ts.
 */
import { cutOut, group, random, sheet } from './paper.mjs';
import { barkStrip, cloud, disc, fan, fir, hills, leaf, mirror, polygon, sliver, smooth, sprig } from './shapes.mjs';

export const STEP = 104;

const BARK = [['#a9502f', '#b85c36'], ['#c56a3e', '#cf7648'], ['#b3552f', '#c0643a'], ['#d98350', '#cc7243'], ['#9c4529', '#a94f30']];
const SLIT = '#4a1f15';
const LEAVES = [['#1f5a3c', '#17492f'], ['#2f7a4b', '#25683f'], ['#4a9a57', '#3a864b'], ['#78bb62', '#5ba656'], ['#b4d977', '#8cc566']];
const PALE_LEAVES = [['#8fb3a4', '#83a899'], ['#a2c2b0', '#95b7a5'], ['#b6d1bc', '#a8c6b1'], ['#c8dec8', '#badbbe'], ['#dcebd4', '#cde1ca']];
const FAR = [['#c3dccb', '#d3e4cf'], ['#9cc4b0', '#b5d3b9'], ['#6fa38f', '#8dba9c']];
const FAR_TRUNK = ['#cbd8c6', '#b0bfa6', '#97917a'];
const GROUND = [['#a9cf9a', '#8fbd84'], ['#6fa866', '#5a9656'], ['#3f7d47', '#2f6a3d'], ['#7a5234', '#5c3b26']];
const FERN = ['#4e9c55', '#357f49'];
const DARK_FERN = ['#2c6c44', '#1f5637'];
const VEIN = '#123c27';
const PALE_VEIN = '#6e9484';

/** Repeats of something every `period`, enough to cover a tile and its margins. */
const around = (period, draw) => [-1, 0, 1].flatMap((k) => draw(k * period));

/* The forest behind ---------------------------------------------------------- */

/** Less grain on what's far off: it can't be seen there, and grain is most of a picture's size. */
const FAR_GRAIN = 0.05;
const FOREST = 800;
const FOREST_HEIGHT = 640;

/** One depth of tall trunks and their canopies, repeating both ways. */
function forest(depth, trunks, seed) {
  const rnd = random(seed);
  const spread = [22, 36, 58][depth];
  const half = [4, 7, 12][depth];
  const tall = [];
  const lit = [];
  const canopy = [];
  for (const x of trunks) {
    const pads = Array.from({ length: [6, 5, 4][depth] }, (_, j, n = [6, 5, 4][depth]) => ({
      y: ((j + 0.2 + rnd() * 0.5) / n) * FOREST_HEIGHT,
      side: (j + trunks.indexOf(x)) % 2 ? 1 : -1,
      r: spread * (0.75 + rnd() * 0.45),
      seed: Math.floor(rnd() * 1e6),
    }));
    around(FOREST, (dx) => {
      tall.push(polygon([[x + dx - half, -80], [x + dx + half, -80], [x + dx + half, FOREST_HEIGHT + 80], [x + dx - half, FOREST_HEIGHT + 80]]));
      lit.push(polygon([[x + dx - half * 0.5, -80], [x + dx + half * 0.1, -80], [x + dx + half * 0.1, FOREST_HEIGHT + 80], [x + dx - half * 0.5, FOREST_HEIGHT + 80]]));
      around(FOREST_HEIGHT, (dy) => {
        for (const p of pads) {
          const px = x + dx + p.side * p.r * 0.8;
          if (px < -140 || px > FOREST + 140 || p.y + dy < -100 || p.y + dy > FOREST_HEIGHT + 100) continue;
          const own = random(p.seed);
          canopy.push(...fan(px, p.y + dy, p.r, p.r * 0.42, 21, own, { reach: 0.95, width: 0.27 }).paths);
          canopy.push(...fan(x + dx - p.side * p.r * 0.5, p.y + dy + p.r * 0.34, p.r * 0.62, p.r * 0.28, 17, own, { reach: 0.95, width: 0.27 }).paths);
        }
        return [];
      });
      return [];
    });
  }
  const lift = [2, 3.4, 5][depth];
  const shadow = [0.2, 0.26, 0.32][depth];
  return [
    sheet(tall, FAR_TRUNK[depth], { lift, shadow, rim: 0.35, grain: FAR_GRAIN }),
    sheet(lit, FAR[depth][1], { lift: 1, shadow: 0, rim: 0.2, grain: 0 }),
    // One flat colour: a gradient would show where the tile repeats going up.
    sheet(canopy, ['#cfe2ce', '#a9ccb5', '#7eaf96'][depth], { lift, shadow, rim: 0.4, grain: FAR_GRAIN }),
  ];
}

/** The hills and firs where the forest behind meets the ground. */
function farGround() {
  const rnd = random(77);
  const firs = [[36, 200, 86], [128, 150, 66], [238, 215, 92], [318, 140, 62], [505, 170, 74], [590, 225, 96], [690, 160, 70], [764, 130, 58]];
  const back = firs.map(([x, h, w]) => [x + 46 + rnd() * 10, h * 0.7, w * 0.72]);
  const trees = (list, base) => list.flatMap(([x, h, w]) => around(FOREST, (dx) => fir(x + dx, base, h, w, 5)));
  return [
    sheet(trees(back, 236), FAR[0], { lift: 2, shadow: 0.2, rim: 0.4, grain: FAR_GRAIN }),
    sheet(hills(232, -160, 960, 80, 20, 420, FOREST, 1), GROUND[0], { lift: 5, shadow: 0.28, grain: FAR_GRAIN }),
    sheet(trees(firs, 258), FAR[1], { lift: 3.4, shadow: 0.26, rim: 0.4, grain: FAR_GRAIN }),
    sheet(hills(256, -200, 1000, 100, 26, 420, FOREST, 3), GROUND[1], { lift: 5, shadow: 0.28, grain: FAR_GRAIN }),
  ];
}

/* The tree ------------------------------------------------------------------- */

const TRUNK = { width: 220, half: 47 };

function trunk() {
  const period = STEP * 2;
  const c = TRUNK.width / 2;
  const [y0, y1] = [-period, period * 2];
  const wood = { fibre: '.5 .06', grain: 0.255, across: true, rim: 0.42 };
  const strips = [[-47, -27, 4, 0], [-29, -8, 1, 1], [-7, 11, 2, 2.2], [10, 31, 0, 3.4], [29, 47, 4, 4.4]];
  const slits = [[-37, 14, 44, 3.4], [-31, 122, 58, 3], [2, 40, 62, 3.6], [6, 150, 40, 2.8], [36, 66, 56, 3.4], [33, 6, 30, 2.4], [-15, 168, 34, 2.6], [22, 112, 26, 2.2]];
  const knots = [[-24, 92], [17, 26]];
  return [
    sheet(barkStrip(c - TRUNK.half, c + TRUNK.half, y0, y1, period, 0.4), ['#5b2a1c', '#6b3322', '#5b2a1c'], { lift: 7, across: true, rim: 0.3, shadow: 0.45 }),
    ...strips.map(([a, b, colour, phase]) => sheet(barkStrip(c + a, c + b, y0, y1, period, phase), BARK[colour], { ...wood, lift: 2.6 })),
    sheet(around(period, (o) => [sliver(c - 15.5, o + 10, 150, 8, 2)]), BARK[3], { ...wood, lift: 1.8 }),
    sheet(around(period, (o) => [sliver(c + 19, o + 84, 124, 8, 2)]), BARK[1], { ...wood, lift: 1.8 }),
    sheet(around(period, (o) => slits.map(([x, y, h, w]) => sliver(c + x, o + y, h, w, (x % 3) * 0.8))), SLIT, { lift: 1, shadow: 0, rim: 0, shade: 0.7 }),
    ...knots.flatMap(([x, y]) => [
      sheet(around(period, (o) => [disc(c + x, o + y, 7.5)]), BARK[3], { lift: 1.8 }),
      sheet(around(period, (o) => [disc(c + x + 0.4, o + y + 0.4, 4.6)]), BARK[4], { lift: 0.8 }),
      sheet(around(period, (o) => [disc(c + x + 0.4, o + y + 0.6, 2)]), SLIT, { lift: 0.3, shadow: 0, rim: 0 }),
    ]),
  ];
}

/** Branch pictures: x is measured from the trunk's middle, less BRANCH.from. */
export const BRANCH = { width: 296, height: 204, from: 8, perch: 124 };

function branch({ side, read, seed }) {
  const rnd = random(seed);
  const leaves = read ? LEAVES : PALE_LEAVES;
  const colour = read ? VEIN : PALE_VEIN;
  const y = BRANCH.perch;
  const X = (v) => v - BRANCH.from;
  const turn = side === 'right' ? (p) => p : (p) => mirror(p, BRANCH.width);
  const cut = (paths, fill, options = {}) => sheet([paths].flat().map(turn), fill, { ...options, ink: options.ink && { ...options.ink, d: turn(options.ink.d) } });
  const out = [];
  const pad = (x, dy, rx, ry, count, shade, lift) => {
    const f = fan(X(x), y + dy, rx, ry, count, rnd);
    out.push(cut(f.paths, leaves[shade], { lift, ink: { d: f.veins, colour, width: 1.1 } }));
  };
  const spray = (x, dy, dx, drop, size, shade, lift) => {
    const s = sprig([X(x), y + dy], [X(x + dx * 0.2), y + dy + drop * 0.7], [X(x + dx), y + dy + drop], 5, size, { open: 0.95 });
    out.push(cut(s.paths, leaves[shade], { lift, ink: { d: s.veins + s.stem, colour } }));
  };
  const twig = (from, bend, to, pairs, size) => {
    const s = sprig([X(from[0]), y + from[1]], [X(bend[0]), y + bend[1]], [X(to[0]), y + to[1]], pairs, size, { width: 0.44, open: 0.9 });
    out.push(cut(s.paths, leaves[4], { lift: 2.6, ink: { d: s.veins + s.stem, colour, width: 0.8 } }));
  };
  pad(176, -56, 62, 42, 17, 0, 6);
  pad(232, -34, 48, 34, 15, 0, 6);
  spray(150, -6, 6, 56, 24, 0, 5);
  spray(212, -8, 12, 60, 24, 0, 5);
  const at = (x, dy) => `${X(x)} ${y + dy}`;
  out.push(cut(`M${at(20, -2)}C${at(56, 9)} ${at(96, 10)} ${at(132, -2)}C${at(170, -15)} ${at(200, -38)} ${at(236, -50)}L${at(239, -44)}C${at(212, -28)} ${at(184, -1)} ${at(146, 14)}C${at(108, 28)} ${at(66, 30)} ${at(20, 46)}Z`, ['#b5603a', '#8a4227'], { lift: 5, fibre: '.06 .5', grain: 0.24 }));
  out.push(cut(`M${at(20, 4)}C${at(60, 14)} ${at(100, 13)} ${at(136, 1)}C${at(158, -6)} ${at(176, -17)} ${at(196, -27)}C${at(176, -9)} ${at(156, 3)} ${at(134, 10)}C${at(100, 20)} ${at(60, 21)} ${at(20, 20)}Z`, ['#d68a58', '#b9683e'], { lift: 1.6, fibre: '.06 .5' }));
  spray(120, 4, 4, 44, 20, 1, 4);
  spray(182, -16, 14, 58, 25, 1, 4.5);
  pad(160, -50, 46, 31, 15, 1, 5);
  pad(212, -52, 50, 34, 16, 1, 5);
  pad(188, -74, 42, 29, 14, 2, 5);
  pad(236, -32, 34, 24, 13, 2, 4.5);
  pad(146, -32, 30, 20, 12, 2, 4);
  pad(203, -42, 33, 22, 13, 3, 4);
  pad(180, -66, 25, 17, 11, 3, 3.4);
  twig([196, -46], [214, -70], [240, -78], 4, 15);
  twig([166, -48], [158, -66], [142, -74], 3, 13);
  return out;
}

/** The top of the tree: the trunk narrows into its crown. */
export const CROWN = { width: 460, height: 380 };

function crown() {
  const rnd = random(88);
  const c = CROWN.width / 2;
  const h = CROWN.height;
  const out = [];
  const pad = (x, y, rx, ry, count, shade, lift) => {
    const f = fan(c + x, y, rx, ry, count, rnd);
    out.push(sheet(f.paths, LEAVES[shade], { lift, ink: { d: f.veins, colour: VEIN, width: 1.1 } }));
  };
  const spray = (x, y, dx, dy, size, shade) => {
    const s = sprig([c + x, y], [c + x + dx * 0.2, y + dy * 0.7], [c + x + dx, y + dy], 5, size, { open: 0.95 });
    out.push(sheet(s.paths, LEAVES[shade], { lift: 4, ink: { d: s.veins + s.stem, colour: VEIN } }));
  };
  pad(-128, 236, 84, 54, 19, 0, 7);
  pad(128, 230, 84, 54, 19, 0, 7);
  pad(0, 128, 118, 96, 23, 0, 7);
  const tapered = (a, b, top) => `M${c + a} ${h - 34}C${c + a * 0.9} ${h - 130} ${c + a * 0.5} ${h - 210} ${c + top} 92C${c + b * 0.5} ${h - 210} ${c + b * 0.9} ${h - 130} ${c + b} ${h - 34}Z`;
  out.push(sheet(tapered(-47, 47, 0), BARK[4], { lift: 6, fibre: '.5 .06', grain: 0.255 }));
  out.push(sheet(tapered(-30, 6, -2), BARK[1], { lift: 2.6, fibre: '.5 .06', grain: 0.255 }));
  out.push(sheet(tapered(9, 34, 3), BARK[0], { lift: 2.6, fibre: '.5 .06', grain: 0.255 }));
  for (const [x, y, dx] of [[-150, 262, -8], [-96, 272, 4], [98, 270, -4], [152, 256, 8]]) spray(x, y, dx, 62, 26, 1);
  pad(-112, 214, 68, 44, 17, 1, 5);
  pad(110, 208, 68, 44, 17, 1, 5);
  pad(-50, 316, 62, 36, 17, 1, 5);
  pad(48, 322, 64, 36, 17, 1, 5);
  pad(-58, 150, 66, 48, 17, 1, 5);
  pad(62, 146, 66, 48, 17, 1, 5);
  pad(0, 96, 74, 58, 18, 2, 5);
  pad(-84, 206, 46, 30, 15, 2, 4.5);
  pad(86, 200, 46, 30, 15, 2, 4.5);
  pad(0, 308, 54, 32, 15, 2, 4.5);
  pad(-28, 140, 44, 32, 14, 3, 4);
  pad(36, 124, 42, 30, 14, 3, 4);
  pad(2, 72, 40, 32, 13, 3, 4);
  pad(4, 196, 48, 32, 14, 3, 4);
  for (const [x, y, dx, dy] of [[-10, 74, -34, -30], [12, 70, 30, -34], [-70, 160, -40, -18], [74, 152, 40, -20], [-96, 206, -38, 6], [100, 200, 38, 4]]) {
    const s = sprig([c + x, y], [c + x + dx * 0.4, y + dy * 0.9], [c + x + dx, y + dy], 4, 17, { width: 0.44, open: 0.9 });
    out.push(sheet(s.paths, LEAVES[4], { lift: 2.6, ink: { d: s.veins + s.stem, colour: VEIN, width: 0.8 } }));
  }
  return out;
}

/* The forest floor ----------------------------------------------------------- */

/** The floor's pictures share a top edge: y = 0 is 90 px above where the trunk meets the ground. */
export const FLOOR = { width: 800, height: 286 };

function fern(x, y, size, fill, lift, lean = 0) {
  return [-3, -2, -1, 0, 1, 2, 3].map((k) => {
    const angle = -Math.PI / 2 + k * 0.36 + lean;
    const length = size * (1 - Math.abs(k) * 0.09);
    const end = [x + Math.cos(angle) * length, y + Math.sin(angle) * length + Math.abs(k) * size * 0.09];
    const s = sprig([x, y], [x + Math.cos(angle) * length * 0.55, y + Math.sin(angle) * length * 0.8], end, 9, size * 0.23, { width: 0.36, open: 1.15 });
    return sheet(s.paths, fill, { lift: lift * (1 - Math.abs(k) * 0.1), ink: { d: s.stem, colour: '#17402b', width: 1.1, opacity: 0.35 } });
  });
}

function toadstool(x, y, s) {
  const p = (dx, dy) => `${(x + s * dx).toFixed(1)} ${(y - s * dy).toFixed(1)}`;
  const stem = ['#fff3dc', '#ead6b2'];
  return [
    sheet(`M${p(-0.15, 0)}C${p(-0.1, 0.3)} ${p(-0.12, 0.5)} ${p(-0.1, 0.7)}L${p(0.1, 0.7)}C${p(0.12, 0.5)} ${p(0.12, 0.3)} ${p(0.18, 0)}Z`, stem, { lift: 2.4 }),
    sheet(`M${p(-0.3, 0.62)}C${p(-0.15, 0.5)} ${p(0.15, 0.5)} ${p(0.3, 0.62)}L${p(0.2, 0.72)}L${p(-0.2, 0.72)}Z`, stem, { lift: 1 }),
    sheet(`M${p(-0.5, 0.6)}C${p(-0.5, 1.22)} ${p(0.5, 1.22)} ${p(0.5, 0.6)}C${p(0.3, 0.7)} ${p(-0.3, 0.7)} ${p(-0.5, 0.6)}Z`, ['#e2543f', '#c23c31'], { lift: 3 }),
    sheet([[-0.2, 0.84, 0.085], [0.08, 0.96, 0.1], [0.29, 0.78, 0.07], [-0.02, 0.74, 0.05]].map(([dx, dy, r]) => disc(x + s * dx, y - s * dy, s * r)), '#fff8ea', { lift: 0.7 }),
  ];
}

/** Behind the roots: the first green rise and the ferns standing on it. */
function floorBack() {
  const ferns = [[52, 200, 108], [213, 202, 76], [588, 202, 82], [738, 200, 100], [852, 200, 108], [-62, 200, 100]];
  return [sheet(hills(188, -160, 960, 80, 20, 460, FLOOR.width, 5), GROUND[2], { lift: 7 }), ...ferns.flatMap(([x, y, s], i) => fern(x, y, s, DARK_FERN, 4, i % 4 < 2 ? 0.1 : -0.1))];
}

/** The tree's foot, with a round door in it. Its middle is the trunk's. */
export const ROOTS = { width: 320, height: 210 };

function roots() {
  const c = ROOTS.width / 2;
  const top = 90;
  const root = (x, up, a, b, down) =>
    `M${c + x} ${top - up}C${c + x + 9} ${top - up * 0.4} ${c + b * 0.66} ${top + 50} ${c + b} ${top + down}L${c + a} ${top + down}C${c + a * 0.66} ${top + 50} ${c + x - 9} ${top - up * 0.4} ${c + x} ${top - up}Z`;
  const list = [[-43, 64, -138, -92, 104, 4], [43, 58, 92, 138, 104, 4], [-36, 34, -104, -56, 106, 0], [37, 44, 56, 106, 106, 0], [-20, 52, -66, -18, 108, 2], [21, 26, 18, 68, 108, 1], [1, 12, -30, 32, 110, 3]];
  const y = top + 52;
  const door = (w, up, curve) => `M${c - w} ${y + 34}L${c - w} ${y + up}C${c - w} ${y - curve} ${c + w} ${y - curve} ${c + w} ${y + up}L${c + w} ${y + 34}Z`;
  return [
    ...list.map(([x, up, a, b, down, colour]) => sheet(root(x, up, a, b, down), BARK[colour], { lift: 3.6, fibre: '.4 .08' })),
    sheet(door(21, 0, 28), SLIT, { lift: 2, shadow: 0, rim: 0.15 }),
    sheet(door(16, 1, 21), ['#4f9a8e', '#35786f'], { lift: 2, ink: { d: `M${c - 5.5} ${y - 14}L${c - 5.5} ${y + 34}M${c + 5.5} ${y - 14}L${c + 5.5} ${y + 34}`, colour: '#10201e', opacity: 0.4 } }),
    sheet(disc(c, y - 2, 5), '#ffe08a', { lift: 0.8 }),
    sheet(disc(c + 10, y + 12, 1.8), '#ffe7a8', { lift: 0.6 }),
  ];
}

/** In front of the roots: the rise that hides their ends, toadstools, grass, earth and fallen leaves. */
function floorFront() {
  const rnd = random(41);
  const w = FLOOR.width;
  const grass = Array.from({ length: 32 }, (_, i) => ({ x: (i + rnd()) * 25, y: 242 + rnd() * 8, blades: [-1, 0, 1].map((k) => [20 + rnd() * 12, -Math.PI / 2 + k * 0.42 + (rnd() - 0.5) * 0.2]) }));
  const fallen = Array.from({ length: 24 }, (_, i) => [(i + rnd()) * (w / 24), 274 + rnd() * 10, 13 + rnd() * 8, rnd() * 6.28]);
  return [
    sheet(hills(200, -160, 960, 80, 18, 460, w, 9), GROUND[2], { lift: 5 }),
    sheet(hills(214, -200, 1000, 100, 22, 460, w, 2), GROUND[2], { lift: 7 }),
    sheet(smooth([[496, 232], [504, 206], [532, 196], [558, 210], [566, 234]]), ['#b9b6a5', '#928f80'], { lift: 4 }),
    ...toadstool(276, 232, 46),
    ...toadstool(308, 238, 31),
    ...toadstool(672, 230, 54),
    ...toadstool(708, 236, 34),
    ...fern(536, 242, 62, FERN, 4),
    ...fern(136, 236, 88, FERN, 4.4, 0.05),
    sheet(hills(240, -100, 900, 100, 18, 460, w, 4), GROUND[2], { lift: 8 }),
    sheet(around(w, (dx) => grass.flatMap((g) => g.blades.map(([length, angle]) => leaf(g.x + dx, g.y, length, 5, angle)))), FERN, { lift: 2.4 }),
    sheet(hills(266, -160, 960, 160, 14, 460, w, 6), GROUND[3], { lift: 8 }),
    sheet(around(w, (dx) => fallen.map(([x, y, length, angle]) => leaf(x + dx, y, length, 7, angle))), ['#e0a04c', '#c9753a'], { lift: 1.8 }),
  ];
}

/* The steps ------------------------------------------------------------------ */

const badge = (ring, face, lift) => [sheet(disc(34, 34, 23), ring, { lift }), sheet(disc(34, 34, 19), face, { lift: 1.2 })];

/* The squirrel, 200 x 200, facing left --------------------------------------- */

function squirrelParts() {
  const fur = ['#e08a45', '#c96f31'];
  const light = ['#d67b38', '#bd6429'];
  const cream = '#fdebd0';
  const pink = '#f0a08a';
  const page = '#fffaf0';
  const print = (d) => ({ d, colour: '#8a7a66', width: 1.3, opacity: 0.5 });
  const cut = (d, fill, lift, more) => sheet(d, fill, { lift, ...more });
  return [
    cut('M110 174C164 186 198 150 196 104C194 58 162 26 126 32C100 37 92 62 106 76C117 87 133 82 136 70C150 84 151 112 138 130C128 143 114 150 108 158Z', ['#d27432', '#b1581f'], 4),
    cut('M122 166C160 170 184 142 183 106C182 70 160 44 132 46C150 50 166 76 164 104C162 134 144 152 122 166Z', ['#eda25d', '#dc8440'], 2),
    cut('M134 158C158 148 172 128 172 104C164 128 150 146 134 158Z', '#fbd3a0', 1.2),
    cut('M66 56C60 38 63 26 70 17C81 28 84 42 80 56Z', '#a9552a', 1.5),
    cut('M60 180C46 152 54 116 78 104C102 92 126 108 130 138C133 162 124 182 104 184Z', fur, 3),
    cut('M106 184C92 170 96 142 116 138C134 136 140 160 132 176C126 186 114 188 106 184Z', light, 2),
    cut('M64 176C54 152 58 128 74 116C88 124 92 152 84 178Z', cream, 1.4),
    cut('M52 178C48 170 56 164 70 166L108 170C116 174 114 186 104 187L62 187C56 187 53 183 52 178Z', light, 2),
    cut('M36 84C34 62 54 46 78 48C102 50 115 68 109 90C103 108 80 115 60 109C45 104 37 96 36 84Z', fur, 3.4),
    cut('M86 56C82 38 90 22 101 12C110 28 111 46 101 62Z', light, 2.2),
    cut('M92 53C90 42 94 32 100 25C104 36 104 46 99 56Z', pink, 0.8),
    cut('M37 88C44 78 62 82 70 94C68 106 56 109 48 104C41 100 37 94 37 88Z', cream, 1.2),
    cut(disc(82, 90, 7), pink, 0.5, { rim: 0.2 }),
    cut(disc(64, 74, 7), '#2a1a14', 0.8, { rim: 0.1 }),
    cut(disc(61.8, 71.6, 2.3), '#ffffff', 0.2, { rim: 0 }),
    cut('M31 82C32 77 41 77 42 82C41 88 33 88 31 82Z', '#3a221a', 0.8),
    cut('M46 156L16 142C14 141 14 118 16 117L47 128L78 116C80 117 80 141 78 142Z', ['#3f7fb5', '#2d6396'], 2.6),
    cut('M46 150C38 140 26 137 18 137L18 113C28 113 39 117 46 126Z', page, 1.6, { ink: print('M23 119C30 120 36 123 41 127M23 125C30 126 36 129 41 133M23 131C30 132 36 135 41 139') }),
    cut('M46 150C54 140 66 137 75 136L75 112C64 113 53 117 46 126Z', page, 1.6, { ink: print('M51 127C57 122 63 120 70 119M51 133C57 128 63 126 70 125M51 139C57 134 63 132 70 131') }),
    cut('M100 122C88 116 74 124 66 138C62 146 70 152 77 147C86 142 98 140 106 134Z', light, 2.4),
  ];
}

/** The squirrel is SQUIRREL.size tall in the middle of its picture, its feet 0.93 of the way down. */
export const SQUIRREL = { size: 120, margin: 22 };

function squirrel() {
  const { size, margin } = SQUIRREL;
  const box = size + margin * 2;
  return [cutOut(group(squirrelParts(), `translate(${margin} ${margin}) scale(${size / 200})`), box, box)];
}

/* Things that pass in front --------------------------------------------------- */

function butterfly([top, bottom, inner, spots], size) {
  const wings = [(p) => p, (p) => mirror(p, 100)].flatMap((turn) => [
    sheet(turn('M49 50C36 58 18 66 16 78C15 90 32 92 40 82C46 74 49 62 49 50Z'), bottom, { lift: 2 }),
    sheet(turn('M49 50C46 26 26 8 10 12C-1 17 4 42 16 52C28 60 42 56 49 50Z'), top, { lift: 2.6 }),
    sheet(turn('M42 45C38 30 26 20 16 22C12 28 18 40 26 45C32 48 38 47 42 45Z'), inner, { lift: 1 }),
    sheet([turn(disc(28, 76, 5)), turn(disc(13, 19, 2.4))], spots, { lift: 0.6 }),
  ]);
  const feelers = { d: 'M50 32C48 22 42 16 36 14M50 32C52 22 58 16 64 14', colour: '#3b2620', width: 1.6, opacity: 1 };
  const body = sheet('M48 30C52 30 53 40 52.5 54C52 68 51 78 50 82C49 78 48 68 47.5 54C47 40 47 30 48 30Z', '#3b2620', { lift: 1.4, ink: feelers });
  return [group([...wings, body], `translate(${size / 2} ${size / 2}) scale(${(size / 100) * 0.72}) translate(-50 -50)`)];
}

const closeLeaves = (from, bend, to) => [sheet(sprig(from, bend, to, 4, 104, { width: 0.42, open: 0.8 }).paths, ['#2c7247', '#1d5736'], { lift: 5 })];

/* The wider forest, seen zoomed out ------------------------------------------- */

const WIDE = { width: 1200, height: 620 };

function wideForest() {
  const rnd = random(512);
  const w = WIDE.width;
  const base = WIDE.height;
  const out = [];
  const row = (depth, xs, height, trunkWidth, spread) => {
    const trunks = [];
    const pads = [];
    for (const x of xs) {
      const top = base - height * (0.72 + rnd() * 0.34);
      const seeds = Array.from({ length: 11 }, () => Math.floor(rnd() * 1e6));
      around(w, (dx) => {
        const cx = x + dx;
        if (cx < -160 || cx > w + 160) return [];
        trunks.push(polygon([[cx - trunkWidth * 0.18, top], [cx + trunkWidth * 0.18, top], [cx + trunkWidth * 0.5, base - 60], [cx + trunkWidth, base], [cx - trunkWidth, base], [cx - trunkWidth * 0.5, base - 60]]));
        seeds.forEach((seed, j) => {
          const own = random(seed);
          const t = j / (seeds.length - 1);
          const r = spread * (0.34 + t * 0.66) * (0.85 + own() * 0.3);
          pads.push(...fan(cx + (j ? (j % 2 ? 1 : -1) * r * 0.62 : 0), top + 6 + t * (base - top) * 0.62, r, r * 0.42, 15, own, { reach: 0.95, width: 0.32 }).paths);
        });
        return [];
      });
    }
    out.push(sheet(trunks, FAR_TRUNK[depth], { lift: 3, shadow: 0.24, rim: 0.35, grain: FAR_GRAIN }), sheet(pads, FAR[depth], { lift: 3 + depth, shadow: 0.28, rim: 0.42, grain: FAR_GRAIN }));
  };
  row(0, [40, 150, 262, 345, 470, 585, 700, 790, 905, 1010, 1120], 560, 9, 40);
  out.push(sheet(hills(base - 96, -300, 1500, 100, 34, base + 120, w, 1), GROUND[0], { lift: 5, shadow: 0.28, grain: FAR_GRAIN }));
  row(1, [95, 232, 402, 538, 748, 860, 1056], 500, 13, 54);
  out.push(sheet(hills(base - 58, -240, 1440, 120, 30, base + 120, w, 3), GROUND[1], { lift: 5, shadow: 0.28, grain: FAR_GRAIN }));
  row(2, [20, 318, 640, 955], 440, 18, 70);
  return out;
}

/* The list ------------------------------------------------------------------- */

const ORANGE = [['#ffb648', '#f7912f'], ['#fb8f3c', '#ea6f2c'], '#ffe2a0', '#fff6dc'];
const BLUE = [['#8fc9ee', '#5ca6dc'], ['#6fb4e4', '#4a90cc'], '#d6eefb', '#ffffff'];

/** The sky from top to bottom: a narrow strip the page stretches over the view. */
const SKY = { width: 16, height: 800 };
const sky = () => [
  {
    defs: '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb7c4"/><stop offset=".45" stop-color="#a8d8d2"/><stop offset=".8" stop-color="#e4ecd0"/><stop offset="1" stop-color="#fbe3b6"/></linearGradient>',
    body: `<rect width="${SKY.width}" height="${SKY.height}" fill="url(#sky)"/>`,
  },
];

function sun() {
  return [['#fdeec6', 162], ['#fbdc9a', 126], ['#f8c56e', 90], ['#f4ab52', 56]].map(([colour, r], i) => {
    const rnd = random(5 + i);
    const points = Array.from({ length: 26 }, (_, k) => {
      const a = (k / 26) * Math.PI * 2;
      const rr = r * (1 + (k % 2 ? 0.035 : -0.02) + (rnd() - 0.5) * 0.02);
      return [175 + Math.cos(a) * rr, 175 + Math.sin(a) * rr];
    });
    return sheet(smooth(points), colour, { lift: 3, shadow: 0.16 });
  });
}

function clouds(size, seed) {
  const rnd = random(seed);
  return [sheet(cloud(size * 1.1, size * 0.72, size, rnd), '#f3f6ee', { lift: 5, shadow: 0.2 }), sheet(cloud(size * 1.32, size * 0.86, size * 0.68, rnd), '#ffffff', { lift: 4, shadow: 0.2 })];
}

/**
 * Every picture: its size in CSS px, what's drawn, the way it repeats (tile), a blur baked in (a
 * close pass is out of focus, so half the pixels are enough: `soft`), and `backdrop` for a big
 * one behind the tree, baked at one pixel per CSS px at every scale and squeezed harder. `lossless`: no stripes in a
 * smooth one. `lazy`: loaded only when it's needed.
 */
export const PICTURES = {
  sky: { ...SKY, draw: sky, backdrop: true, lossless: true },
  sun: { width: 350, height: 350, draw: sun, backdrop: true },
  'cloud-big': { width: 230, height: 130, draw: () => clouds(100, 31), backdrop: true },
  'cloud-small': { width: 140, height: 80, draw: () => clouds(60, 32), backdrop: true },
  'forest-far': { width: FOREST, height: FOREST_HEIGHT, tile: 'xy', draw: () => [...forest(0, [26, 118, 204, 296, 372, 452, 548, 634, 722], 70), ...forest(1, [72, 250, 336, 498, 606, 770], 79)], backdrop: true },
  'forest-near': { width: FOREST, height: FOREST_HEIGHT, tile: 'xy', draw: () => forest(2, [84, 232, 566, 712], 88), backdrop: true },
  'far-ground': { width: FOREST, height: 300, tile: 'x', draw: farGround, backdrop: true },
  trunk: { width: TRUNK.width, height: STEP * 2, tile: 'y', draw: trunk },
  'branch-right': { ...BRANCH, draw: () => branch({ side: 'right', read: true, seed: 107 }) },
  'branch-left': { ...BRANCH, draw: () => branch({ side: 'left', read: true, seed: 114 }) },
  'branch-right-pale': { ...BRANCH, draw: () => branch({ side: 'right', read: false, seed: 107 }) },
  'branch-left-pale': { ...BRANCH, draw: () => branch({ side: 'left', read: false, seed: 114 }) },
  crown: { ...CROWN, draw: crown },
  'floor-back': { ...FLOOR, tile: 'x', draw: floorBack },
  roots: { ...ROOTS, draw: roots },
  'floor-front': { ...FLOOR, tile: 'x', draw: floorFront },
  'step-read': { width: 68, height: 68, draw: () => badge('#c98a4e', ['#fff6df', '#f1dfb8'], 3.4) },
  'step-unread': { width: 68, height: 68, draw: () => badge('#dfe3d2', ['#f3f1e4', '#dfe3d2'], 3.4) },
  squirrel: { width: SQUIRREL.size + SQUIRREL.margin * 2, height: SQUIRREL.size + SQUIRREL.margin * 2, draw: squirrel },
  'butterfly-orange': { width: 80, height: 80, draw: () => butterfly(ORANGE, 80) },
  'butterfly-blue': { width: 64, height: 64, draw: () => butterfly(BLUE, 64) },
  'close-left': { width: 340, height: 340, draw: () => closeLeaves([60, 300], [120, 190], [236, 128]), blur: 5, soft: true },
  'close-right': { width: 340, height: 340, draw: () => closeLeaves([285, 45], [200, 70], [118, 170]), blur: 5, soft: true },
  'wide-forest': { ...WIDE, tile: 'x', draw: wideForest, backdrop: true, lazy: true },
};
