/**
 * Hot-Air Balloon in cut paper: a chain up from a meadow, and the balloon that rises beside it. Sizes are CSS px;
 * where each picture goes is in src/screens/journeys/paper/balloon/scene.ts.
 */
import { random, sheet } from './paper.mjs';
import { bigLink, cloudBand, LINKS, place, puff, raw, rope, row, rr, skyPicture, smallLinks, sunPicture } from './parts.mjs';
import { disc, leaf, polygon, smooth } from './shapes.mjs';

const CREAM = ['#fff1d6', '#ecd3a6'];
const PALETTES = {
  red: [['#e2604a', '#bf4236'], CREAM, ['#f0ad45', '#d98a2c'], CREAM, ['#4f9f97', '#377c78']],
  blue: [['#5d9fd0', '#3e7cb3'], ['#fff4de', '#ecd9b4'], ['#5d9fd0', '#3e7cb3'], ['#fff4de', '#ecd9b4'], ['#5d9fd0', '#3e7cb3']],
  plum: [['#a868a8', '#83488a'], ['#f3b4b8', '#dc8c98'], ['#a868a8', '#83488a'], ['#f3b4b8', '#dc8c98'], ['#a868a8', '#83488a']],
  green: [['#6fae62', '#4b8b4b'], ['#f8dd86', '#e3b854'], ['#6fae62', '#4b8b4b'], ['#f8dd86', '#e3b854'], ['#6fae62', '#4b8b4b']],
};

/** A balloon round (0, 0): 144 wide, its basket's floor at y = 142; the basket's front apart, for the avatar to go behind. */
function balloon(paper) {
  const edge = [[0, -76], [-41, -76], [-72, -43], [-72, 0], [-72, 38], [-30, 60], [-17, 86]];
  const folds = [-1, -0.62, -0.22, 0.22, 0.62, 1];
  const gore = (a, b) => {
    const at = (k, i) => `${(-edge[i][0] * k).toFixed(1)} ${edge[i][1]}`;
    return `M${at(a, 0)}C${at(a, 1)} ${at(a, 2)} ${at(a, 3)}C${at(a, 4)} ${at(a, 5)} ${at(a, 6)}L${at(b, 6)}C${at(b, 5)} ${at(b, 4)} ${at(b, 3)}C${at(b, 2)} ${at(b, 1)} ${at(b, 0)}Z`;
  };
  // A swag of bunting round the middle.
  const flags = [-60, -40, -20, 0, 20, 40, 60].map((x) => {
    const y = 14 - (x * x) / 420;
    return polygon([[x - 9, y - 2 + ((x + 9) * (x + 9)) / 9000], [x + 9, y - 2], [x, y + 15]]);
  });
  const back = [
    sheet(gore(-1, 1), paper[0], { lift: 7 }),
    ...[0, 4, 1, 3, 2].map((i) => sheet(gore(folds[i], folds[i + 1]), paper[i], { lift: i === 2 ? 3 : 2, shadow: 0.3 })),
    sheet(flags.filter((_, i) => i % 2 === 0), ['#fff6e0', '#efdcb6'], { lift: 1.6 }),
    sheet(flags.filter((_, i) => i % 2 === 1), paper[2], { lift: 1.6 }),
    sheet(rr(-19, 83, 38, 8, 4), ['#b06a3c', '#8d4e2b'], { lift: 2 }),
    sheet([polygon([[-17, 90], [-15, 90], [-17, 118], [-19, 118]]), polygon([[15, 90], [17, 90], [19, 118], [17, 118]])], '#7a4a2c', { lift: 1 }),
  ];
  const front = [
    sheet(rr(-22, 118, 44, 27, 8), ['#d79a5b', '#a9693a'], {
      lift: 4,
      ink: { d: 'M-20 125L20 125M-20 132L20 132M-20 139L20 139M-13 119L-13 144M-4 119L-4 144M5 119L5 144M14 119L14 144', colour: '#5c341d', width: 1.2, opacity: 0.5 },
    }),
    sheet(rr(-25, 114, 50, 8, 4), ['#b06a3c', '#8d4e2b'], { lift: 2.4 }),
    sheet([disc(-26, 130, 5.5), disc(26, 130, 5.5)], ['#f1d9a8', '#cfae74'], { lift: 1.6 }),
  ];
  return { back, front };
}
const mini = (name, s) => ({
  width: Math.ceil(164 * s),
  height: Math.ceil(240 * s),
  draw: () => {
    const { back, front } = balloon(PALETTES[name]);
    return [place([...back, ...front], 82 * s, 84 * s, s)];
  },
});

export function bird(x, y, s, flip = 1, paper = ['#51698c', '#38496b'], turn = 0) {
  return place(
    [
      sheet('M0 0C-14 -26 -40 -34 -62 -30C-46 -22 -34 -8 -20 8Z', paper, { lift: 3 }),
      sheet('M-34 6C-20 -8 6 -10 24 0L36 4L24 9C6 18 -16 16 -34 12L-58 22L-50 8L-62 -2Z', paper, { lift: 3 }),
      sheet('M-14 9C0 14 12 12 24 8C10 5 -2 5 -14 9Z', '#fff1d6', { lift: 1, shadow: 0.2 }),
      sheet('M-4 2C2 -26 24 -42 48 -44C36 -30 24 -10 12 6Z', paper, { lift: 3.4 }),
      sheet(disc(23, 2, 1.8), '#1d1a20', { lift: 0.3, shadow: 0 }),
    ],
    x,
    y,
    s,
    flip,
    turn,
  );
}

/* The land ---------------------------------------------------------------------- */

const LAND = 960;
function tree(x, y, s, paper) {
  const rnd = random(Math.round(x * 7 + y));
  const ball = (cx, cy, n, big, small, wobble, tall = 1) =>
    smooth(
      Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2;
        const q = (k % 2 ? big : small) * s * (1 + (rnd() - 0.5) * wobble);
        return [cx + Math.cos(a) * q, cy + Math.sin(a) * q * tall];
      }),
    );
  return [
    sheet(polygon([[x - 3 * s, y], [x + 3 * s, y], [x + 2 * s, y - 26 * s], [x - 2 * s, y - 26 * s]]), '#8d5a38', { lift: 2 }),
    sheet(ball(x, y - 38 * s, 14, 21, 18, 0.1, 1.1), paper, { lift: 4 }),
    sheet(ball(x - 4 * s, y - 43 * s, 10, 11, 9, 0), ['#a8d27a', '#7fb65f'], { lift: 2 }),
  ];
}
const GREENS = [['#4f9450', '#36753f'], ['#5fa457', '#448548']];

/** The country beyond the meadow: hills, a windmill, a barn and fields. y = 0 is 470 down the still. */
function country() {
  const furrows = (list) => ({ ink: { d: list, colour: '#4b5a23', width: 1.4, opacity: 0.28 } });
  return [
    row(LAND, 90, 96, 34, 300, 2, ['#b9d8c2', '#a3c9ae'], { lift: 4 }),
    row(LAND, 118, 160, 40, 300, 6, ['#a5cb97', '#8bb980'], { lift: 5 }),
    sheet(polygon([[598, 100], [624, 100], [620, 44], [602, 44]]), CREAM, { lift: 4 }),
    sheet(smooth([[599, 46], [611, 31], [623, 46]]), ['#c8553f', '#a53f33'], { lift: 2.4 }),
    place([0, 90, 180, 270].map((a) => place([sheet(polygon([[-2, 0], [2, 0], [2, -40], [-2, -40]]), '#8d5a38', { lift: 1.4 }), sheet(rr(2, -40, 10, 30, 2), ['#fff8ea', '#ead9b8'], { lift: 1.8 })], 0, 0, 1, 1, a + 24)), 611, 48),
    sheet(polygon([[540, 114], [578, 114], [578, 92], [540, 92]]), ['#c8553f', '#a53f33'], { lift: 3 }),
    sheet(polygon([[534, 94], [559, 75], [584, 94]]), ['#6b4a3a', '#543628'], { lift: 2.4 }),
    sheet(rr(552, 100, 13, 14, 2), '#fff1d6', { lift: 0.8 }),
    row(LAND, 150, 192, 32, 300, 3, ['#e6c765', '#d0a746'], { lift: 5, ...furrows('M520 132L700 178M500 138L660 186M560 128L730 170') }),
    row(LAND, 172, 120, 26, 300, 7, ['#86b865', '#699f53'], { lift: 5, ...furrows('M250 172L400 206M240 184L370 214M290 166L430 198') }),
    ...[[668, 166, 1, 0], [644, 172, 0.74, 1], [312, 168, 0.8, 0], [820, 164, 0.9, 1], [96, 166, 0.95, 0], [128, 172, 0.7, 1]].flatMap(([x, y, s, c]) => tree(x, y, s, GREENS[c])),
  ];
}

/** The meadow the chain is hooked in: a rise, then a fence, flowers and grass. y = 0 is the rise's own top. */
const MEADOW = 800;
const meadowBack = () => [row(MEADOW, 34, 80, 16, 220, 5, ['#6fae5b', '#549349'], { lift: 7 })];
function meadowFront() {
  const rnd = random(12);
  const near = (x, margin = 30) => [x, ...(x < margin ? [x + MEADOW] : x > MEADOW - margin ? [x - MEADOW] : [])];
  const flowers = Array.from({ length: 50 }, (_, i) => ({ x: rnd() * MEADOW, y: 44 + rnd() * 105, c: ['#e2604a', '#f7c44f', '#fff6e0', '#a868a8'][i % 4] })).flatMap(({ x: at, y, c }) =>
    near(at).flatMap((x) => [
      sheet(polygon([[x - 0.8, y], [x + 0.8, y], [x + 0.8, y + 12], [x - 0.8, y + 12]]), '#3f7d47', { lift: 1, shadow: 0.2 }),
      sheet([0, 1, 2, 3, 4].map((k) => disc(x + Math.cos(k * 1.257) * 3.6, y + Math.sin(k * 1.257) * 3.6, 2.7)), c, { lift: 1.5 }),
      sheet(disc(x, y, 1.9), '#f0a92e', { lift: 0.5 }),
    ]),
  );
  const grass = Array.from({ length: 118 }, (_, i) => [i * 6.8 + rnd() * 4, 136 + rnd() * 24, 16 + rnd() * 10, -1.57 + (rnd() - 0.5) * 0.7]);
  return [
    row(MEADOW, 48, 100, 18, 180, 9, ['#5a9d50', '#438243'], { lift: 7 }),
    ...Array.from({ length: 19 }, (_, i) => sheet(rr(i * 50 - 58, 86, 7, 38, 2), ['#f3e2bd', '#cfb283'], { lift: 2.6 })),
    sheet([rr(-80, 94, MEADOW + 160, 6, 3), rr(-80, 108, MEADOW + 160, 6, 3)], ['#fff1d6', '#dcc294'], { lift: 2.4 }),
    row(MEADOW, 126, 80, 14, 180, 1, ['#4c8f48', '#34713b'], { lift: 7 }),
    ...flowers,
    sheet(grass.flatMap(([at, y, length, angle]) => near(at).map((x) => leaf(x, y, length, 4, angle))), ['#6fb35a', '#4a8f49'], { lift: 2 }),
  ];
}

/** The hook the chain starts from, and the two pegs. The chain's middle is at x = 220. */
const mooring = () => [
  sheet(rr(194, 22, 52, 20, 8), ['#8f8a7c', '#6f6b60'], { lift: 4 }),
  sheet(rr(211, 8, 18, 22, 9) + rr(216, 14, 8, 10, 4, true), ['#b9b4a4', '#8a8577'], { lift: 2 }),
  ...[[23, 80], [173, 82]].map(([x, y]) => sheet(polygon([[x - 3, y - 14], [x + 4, y - 14], [x + 2, y + 8], [x - 1, y + 8]]), ['#b06a3c', '#8d4e2b'], { lift: 2.4 })),
];

function kite() {
  return [
    sheet(polygon([[34, 6], [58, 42], [34, 88], [10, 42]]), ['#e2604a', '#bf4236'], { lift: 3 }),
    sheet(polygon([[34, 6], [34, 88], [10, 42]]), ['#f7c44f', '#e0a23a'], { lift: 1.4 }),
    raw('<path d="M34 88Q22 116 36 140T28 186" fill="none" stroke="#8a5a34" stroke-width="1.4"/>'),
    sheet([polygon([[22, 108], [35, 113], [23, 121]]), polygon([[26, 140], [40, 143], [30, 153]]), polygon([[18, 164], [33, 168], [22, 177]])], '#fff1d6', { lift: 1.4 }),
  ];
}

/* The clouds --------------------------------------------------------------------- */

const SKY = 960;
const FAR_CLOUD = ['#eef5f4', '#d3e4e8'];
/** A stretch of clouds across the sky: [x, y, size] each. */
const cloudStrip = (list, seed, paper, lift) => list.flatMap(([at, y, size], i) => [at, ...(at < size ? [at + SKY] : at > SKY - size ? [at - SKY] : [])].map((x) => puff(x, y, size, seed + i, paper, lift)));
/** Banks of cloud right across, rounded above and below. */
const banks = () => [
  cloudBand(SKY, 60, 60, 64, 34, 3, ['#fdeed6', '#f2d9b4']),
  puff(610, 62, 60, 51, ['#fffaf0', '#f3e6cf']),
  puff(180, 68, 64, 52, ['#fffaf0', '#f3e6cf']),
  cloudBand(SKY, 112, 60, 80, 40, 7, ['#fff7e8', '#f3e3c8']),
];
const topBanks = () => [cloudBand(SKY, 60, 90, 96, 46, 2, ['#ffffff', '#e9eef0']), puff(300, 64, 70, 53), puff(720, 72, 60, 54), cloudBand(SKY, 140, 90, 80, 40, 5, ['#ffffff', '#f1f4f3'])];

/** A few paper stars, where the sky is darkest. */
function stars() {
  const rnd = random(9);
  const list = Array.from({ length: 34 }, () => [10 + rnd() * (SKY - 20), 10 + rnd() * 170, 2 + rnd() * 2.6]);
  return [sheet(list.map(([x, y, r]) => polygon(Array.from({ length: 8 }, (_, k) => [x + Math.cos(k * 0.785) * (k % 2 ? r * 0.45 : r * 1.5), y + Math.sin(k * 0.785) * (k % 2 ? r * 0.45 : r * 1.5)]))), '#fff3cf', { lift: 1.4, shadow: 0.2 })];
}

/* Zoomed out ----------------------------------------------------------------------- */

const WIDE = 1200;
/** Patchwork fields to the horizon. */
function wideFields() {
  const papers = [['#e6c765', '#d0a746'], ['#86b865', '#699f53'], ['#a5cb97', '#8bb980'], ['#c98d52', '#ad7440'], ['#6fae5b', '#549349'], ['#f1dc8f', '#dcbf64']];
  const out = [row(WIDE, 44, 150, 34, 300, 2, ['#b9d8c2', '#a3c9ae'], { lift: 3 }), row(WIDE, 62, 120, 26, 300, 6, ['#a5cb97', '#8bb980'], { lift: 3 })];
  const rows = [[74, 26, 100], [98, 36, 120], [132, 48, 150], [178, 122, 200]];
  rows.forEach(([y, h, w], r) => {
    const lean = 14 + r * 8;
    const n = WIDE / w;
    for (let i = -1; i <= n; i++) {
      const x = i * w + (r % 2) * w * 0.4;
      const paper = papers[(((i + n) % n) * (r + 2) + r * 3) % papers.length];
      out.push(
        sheet(polygon([[x + lean, y], [x + w + lean - 3, y], [x + w - 3, y + h], [x, y + h]]), paper, {
          lift: 2.4,
          grain: 0.08,
          ink: i % 2 ? { d: [0.25, 0.5, 0.75].map((k) => `M${x + w * k + lean} ${y + 3}L${x + w * k} ${y + h - 3}`).join(''), colour: '#4b5a23', width: 1.2, opacity: 0.24 } : undefined,
        }),
      );
    }
  });
  const rnd = random(77);
  for (let i = 0; i < 26; i++) {
    const [x, y] = [30 + rnd() * (WIDE - 60), 80 + rnd() * 120];
    out.push(sheet([disc(x, y, 4 + y / 40), disc(x + 6, y + 2, 3 + y / 50)], GREENS[i % 2], { lift: 2 }));
  }
  return out;
}
const wideClouds = () => {
  const at = (list, seed, paper) => list.flatMap(([cx, y, size], i) => [cx, ...(cx < size ? [cx + WIDE] : cx > WIDE - size ? [cx - WIDE] : [])].map((x) => puff(x, y, size, seed + i, paper, 4)));
  return [
    ...at([[80, 90, 60], [250, 50, 44], [430, 110, 56], [640, 60, 50], [850, 100, 62], [1050, 56, 46]], 71, FAR_CLOUD),
    ...at([[160, 160, 74], [360, 190, 60], [540, 170, 78], [760, 196, 66], [960, 168, 76], [1150, 192, 62]], 83),
  ];
};

const LINK = { width: 72, height: 86 };
export const PICTURES = {
  // Three views tall: the evening above the clouds, the blue between, and the morning over the fields.
  sky: skyPicture(1200, [[0, '#2f5f9e'], [0.12, '#6aa6d2'], [0.22, '#f6d9a8'], [0.3, '#fbe9c6'], [0.4, '#a9cfe0'], [0.5, '#4f97c4'], [0.66, '#8cc6dc'], [0.72, '#6db4cf'], [0.84, '#a9d8dc'], [0.93, '#f4ead0'], [1, '#fbe3b6']]),
  sun: sunPicture(230),
  country: { width: LAND, height: 260, tile: 'x', draw: country, backdrop: true },
  'clouds-far': { width: SKY, height: 230, tile: 'x', draw: () => cloudStrip([[90, 60, 46], [300, 150, 40], [470, 60, 36], [640, 170, 50], [800, 70, 44]], 11, FAR_CLOUD, 4), backdrop: true },
  'clouds-low': { width: SKY, height: 210, tile: 'x', draw: () => cloudStrip([[130, 130, 74], [420, 80, 60], [600, 140, 58], [850, 90, 78]], 23, undefined, 6), backdrop: true },
  'clouds-thick': { width: SKY, height: 300, tile: 'x', draw: () => cloudStrip([[60, 90, 92], [270, 180, 78], [430, 80, 64], [560, 200, 96], [760, 100, 88], [900, 220, 74]], 37, undefined, 7), backdrop: true },
  stars: { width: SKY, height: 190, tile: 'x', draw: stars, backdrop: true },
  banks: { width: SKY, height: 220, tile: 'x', draw: banks, backdrop: true },
  'top-banks': { width: SKY, height: 280, tile: 'x', draw: topBanks },
  'link-read': { ...LINK, ...bigLink(LINKS.read, true) },
  'link-unread': { ...LINK, ...bigLink(LINKS.unread, false) },
  'chain-read': smallLinks(LINKS.read),
  'chain-unread': smallLinks(LINKS.unread),
  clasp: { width: 34, height: 50, draw: () => [sheet(rr(6, 6, 22, 36, 11) + rr(12, 13, 10, 22, 5, true), LINKS.read[0], { lift: 3.2, rim: 0.7 })] },
  'meadow-back': { width: MEADOW, height: 200, tile: 'x', draw: meadowBack },
  mooring: { width: 260, height: 100, draw: mooring },
  'meadow-front': { width: MEADOW, height: 160, tile: 'x', draw: meadowFront },
  balloon: { width: 176, height: 236, draw: () => [place(balloon(PALETTES.red).back, 88, 86, 1.06)] },
  basket: { width: 84, height: 50, draw: () => [place(balloon(PALETTES.red).front, 42, -115, 1.06)] },
  'ropes-start': { width: 220, height: 130, draw: () => [rope('M80 82Q48 102 26 108'), rope('M122 82Q158 100 176 110'), rope('M124 86Q168 68 199 16', 2)] },
  tie: { width: 90, height: 40, draw: () => [rope('M6 12Q48 28 80 14', 2)] },
  loose: { width: 50, height: 80, draw: () => [rope('M8 8C40 28 12 46 34 68', 2.4)] },
  birds: { width: 170, height: 110, draw: () => [bird(102, 44, 0.66, -1, undefined, -6), bird(148, 84, 0.44, -1), bird(54, 88, 0.4, -1)] },
  kite: { width: 72, height: 196, draw: kite },
  'balloon-blue': mini('blue', 0.4),
  'balloon-green': mini('green', 0.46),
  'balloon-plum': mini('plum', 0.5),
  'close-cloud': { width: 420, height: 260, draw: () => [puff(210, 150, 150, 47, ['#ffffff', '#f2f6f6'], 2)], blur: 7, soft: true },
  'wide-fields': { width: WIDE, height: 260, tile: 'x', draw: wideFields, backdrop: true },
  'wide-clouds': { width: WIDE, height: 250, tile: 'x', draw: wideClouds, backdrop: true },
};
