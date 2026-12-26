/**
 * Ocean Cliff in cut paper: a puffin hops from ledge to ledge up a sea cliff to its nest just below the lighthouse.
 * Sizes are CSS px; where each picture goes is in src/screens/journeys/paper/cliff/scene.ts.
 */
import { cutOut, group, random, sheet } from './paper.mjs';
import { around, ell, glow, place, puff, raw, row, rr, skyPicture, sunPicture } from './parts.mjs';
import { cloud, disc, leaf, polygon, smooth } from './shapes.mjs';
import { clip, line } from './space.mjs';

const WHITE = ['#ffffff', '#e4e4e0'];
const BLACK = ['#3a3f52', '#242838'];
const ORANGE = ['#f7903c', '#dd6426'];
const ROCK = ['#a48f7b', '#bba68e', '#d9c8ae', '#8c7768'];
const TURF = ['#8cc06a', '#5f9a4d'];

/* The birds ----------------------------------------------------------------------------- */

/** A puffin facing right, its feet at (0, 0), 82 tall. */
const puffin = () => [
  sheet(['M-12 -6L-13 1L-19 4L-3 4L-6 -6Z', 'M6 -6L6 1L1 4L18 4L12 -6Z'], ORANGE, { lift: 1.6 }),
  sheet('M-20 -14L-34 -4L-22 -4Z', BLACK, { lift: 2 }),
  sheet('M-14 -58C-28 -44 -30 -18 -16 -6C-4 2 14 0 20 -10C28 -26 24 -46 14 -58Z', BLACK, { lift: 3.4 }),
  sheet('M4 -50C-8 -36 -10 -14 0 -4C10 -1 18 -5 21 -14C26 -30 20 -44 14 -52Z', WHITE, { lift: 1.8 }),
  sheet('M-12 -62C-12 -78 2 -86 14 -82C26 -78 28 -62 20 -52C10 -46 -8 -48 -12 -62Z', BLACK, { lift: 3 }),
  sheet('M2 -66C4 -76 18 -78 23 -69C26 -60 20 -51 12 -51C4 -52 0 -58 2 -66Z', WHITE, { lift: 1.4 }),
  sheet('M21 -73C31 -74 40 -66 43 -56C36 -54 28 -53 21 -53C23 -60 23 -66 21 -73Z', ['#f58b3c', '#d9482c'], { lift: 2.2 }),
  sheet('M21 -73C25 -74 28 -73 30 -72C32 -66 31 -59 29 -53L21 -53C23 -60 23 -66 21 -73Z', ['#5c6f8c', '#43546f'], { lift: 0.8 }),
  sheet('M30 -72L32.5 -71C34 -65 34 -59 32 -53.5L29 -53C31 -59 32 -66 30 -72Z', '#ffd866', { lift: 0.6 }),
  sheet(polygon([[7, -65], [17, -65], [12, -72]]), '#d9553a', { lift: 0.4, shadow: 0 }),
  sheet(disc(12, -65, 2.8), '#1a1c28', { lift: 0.4, shadow: 0 }),
  sheet(disc(11.2, -66, 0.9), '#fff', { lift: 0.1, shadow: 0, rim: 0 }),
  sheet('M-15 -48C-28 -36 -30 -20 -20 -12C-10 -16 -4 -32 -8 -46Z', ['#4c5269', '#2e3346'], { lift: 2.4 }),
];
const chick = () => [
  sheet(
    smooth(
      Array.from({ length: 18 }, (_, k) => {
        const far = k % 2 ? 17 : 14.5;
        return [Math.cos(k * 0.349) * far, -15 + Math.sin(k * 0.349) * far];
      }),
    ),
    ['#8d8a98', '#6b6878'],
    { lift: 2.6 },
  ),
  sheet(ell(4, -10, 8, 8), '#e9e6e4', { lift: 0.8 }),
  sheet(polygon([[12, -24], [24, -19], [12, -15]]), ['#7a7488', '#5b566a'], { lift: 1 }),
  sheet(disc(6, -21, 2.2), '#1a1c28', { lift: 0.2, shadow: 0 }),
  sheet(disc(5.4, -21.8, 0.7), '#fff', { lift: 0.1, shadow: 0, rim: 0 }),
];
/** The seabirds: body, wings and their tips, head and beak. */
const KINDS = {
  gull: { body: WHITE, wing: ['#b7c3d0', '#93a3b5'], tip: ['#3a4152', '#2a303f'], head: WHITE, beak: '#f4b63f' },
  gannet: { body: WHITE, wing: WHITE, tip: ['#3a4152', '#242a38'], head: ['#fbe3a4', '#eec56c'], beak: '#9db7c9' },
  booby: { body: WHITE, wing: ['#8d6a52', '#6b4c3a'], tip: ['#6b4c3a', '#523828'], head: ['#c9a98a', '#a88668'], beak: '#5fa3cf' },
};
const BLUE_FEET = ['#6fc3ea', '#3f93c8'];
/** One in flight, facing right: 126 x 86 at full size, its middle at (0, 0). */
const flying = (kind) => {
  const { body, wing, tip, head, beak } = KINDS[kind];
  return [
    sheet('M4 -4C-6 -24 -30 -40 -62 -44C-46 -32 -30 -16 -16 2Z', wing, { lift: 2.6 }),
    sheet('M-62 -44C-52 -43 -44 -40 -37 -37L-34 -24C-44 -32 -52 -38 -62 -44Z', tip, { lift: 1 }),
    sheet('M-34 4C-16 -9 10 -9 28 -4C32 4 22 10 6 12C-10 13 -24 11 -34 8L-52 12L-48 5L-54 0Z', body, { lift: 3 }),
    ...(kind === 'booby' ? [sheet(['M-18 11L-30 17L-14 15Z', 'M-10 12L-20 20L-4 16Z'], BLUE_FEET, { lift: 1.4 }), sheet('M-34 4C-16 -9 10 -9 24 -5C8 0 -14 2 -34 6L-52 10L-48 4L-54 0Z', wing, { lift: 1 })] : []),
    sheet(disc(28, -3, 8.6), head, { lift: 1.8 }),
    sheet(polygon([[35, -6], [53, 0], [35, 2]]), beak, { lift: 1.2 }),
    sheet(disc(31, -5, 1.7), '#1a1c28', { lift: 0.2, shadow: 0 }),
    sheet('M12 -2C12 -26 32 -48 60 -58C52 -40 34 -14 -6 5Z', wing, { lift: 3.4 }),
    sheet('M60 -58C50 -54 42 -50 36 -45L38 -30C48 -40 55 -48 60 -58Z', tip, { lift: 1 }),
  ];
};
const flight = (kind) => ({ width: 78, height: 62, draw: () => [place(flying(kind), 38, 43, 0.56, 1, -7)] });
/** A blue-footed booby on a lump of rock of its own, its feet at (0, 0). */
const booby = () => [
  sheet(polygon([[-32, 2], [-14, -3], [16, -2], [33, 3], [27, 15], [8, 24], [-16, 21], [-29, 13]]), ['#dccaae', '#a48d76'], { lift: 5, grain: 0.2 }),
  sheet(['M-10 -5L-16 3L0 3L-3 -5Z', 'M4 -5L0 3L16 3L10 -5Z'], BLUE_FEET, { lift: 1.6 }),
  sheet('M-12 -46C-22 -30 -22 -10 -10 -3C4 0 14 -6 15 -20C16 -34 10 -44 4 -50Z', WHITE, { lift: 3 }),
  sheet('M-12 -46C-22 -30 -28 -8 -24 4C-12 -4 -4 -20 -4 -40Z', ['#8d6a52', '#6b4c3a'], { lift: 2 }),
  sheet(disc(2, -54, 11), KINDS.booby.head, { lift: 2.4 }),
  sheet(polygon([[10, -59], [30, -52], [10, -48]]), ['#7dbce0', '#4c8db8'], { lift: 1.6 }),
  sheet(disc(6, -56, 2.6), '#fff6d8', { lift: 0.4, shadow: 0 }),
  sheet(disc(6.5, -56, 1.4), '#1a1c28', { lift: 0.1, shadow: 0 }),
];
const diving = () => [
  line('M-16 -150L-10 -74M0 -176L1 -80M15 -146L10 -74', '#ffffff', 2, 0.7),
  sheet('M-8 -52L0 -66L8 -52C14 -26 13 4 7 22L-7 22C-13 4 -14 -26 -8 -52Z', WHITE, { lift: 3.4 }),
  sheet('M-8 6C-22 -8 -24 -40 -14 -72C-6 -52 -4 -20 -4 4Z', WHITE, { lift: 2 }),
  sheet('M8 6C22 -8 24 -40 14 -72C6 -52 4 -20 4 4Z', WHITE, { lift: 2 }),
  sheet(['M-14 -72C-20 -56 -21 -44 -20.6 -34C-14 -40 -10 -48 -9.6 -54Z', 'M14 -72C20 -56 21 -44 20.6 -34C14 -40 10 -48 9.6 -54Z'], ['#3a4152', '#242a38'], { lift: 1 }),
  sheet('M-7 20C-9 32 -4 40 0 40C4 40 9 32 7 20C3 17 -3 17 -7 20Z', KINDS.gannet.head, { lift: 1.6 }),
  sheet(polygon([[-3.6, 38], [3.6, 38], [0, 56]]), '#9db7c9', { lift: 1.2 }),
  sheet([disc(-4, 31, 1.5), disc(4, 31, 1.5)], '#1a1c28', { lift: 0.2, shadow: 0 }),
];

/* The cliff --------------------------------------------------------------------------------- */

/** The rock behind, repeating both ways: it goes on to the view's edge. */
const FACE = { width: 640, height: 832 };
/** Shapes scattered over the tile, drawn again past its ends so it joins. */
function scattered(shape, x, y) {
  const list = [];
  for (const dx of [-FACE.width, 0, FACE.width])
    for (const dy of [-FACE.height, 0, FACE.height]) if (x + dx > -130 && x + dx < FACE.width + 130 && y + dy > -130 && y + dy < FACE.height + 130) list.push(shape(x + dx, y + dy));
  return list;
}
function face() {
  const rnd = random(11);
  const blocks = [[], [], []];
  const spots = [];
  const away = (a, b, size) => Math.min(Math.abs(a - b), size - Math.abs(a - b));
  // Clear of each other, but some with a second one half behind.
  while (spots.length < 38) {
    const spot = [rnd() * FACE.width, rnd() * FACE.height];
    if (spots.every(([x, y]) => Math.hypot(away(x, spot[0], FACE.width), away(y, spot[1], FACE.height)) > 74)) spots.push(spot);
  }
  const all = spots.flatMap(([x, y], i) => (i % 3 ? [[x, y]] : [[x, y], [x + 24, y + 17]]));
  for (const [i, [x, y]] of all.entries()) {
    const w = 26 + rnd() * 46;
    const h = 14 + rnd() * 26;
    blocks[i % 3].push(...scattered((a, b) => polygon([[a - w / 2, b - h * 0.3], [a - w * 0.2, b - h / 2], [a + w * 0.36, b - h * 0.42], [a + w / 2, b + h * 0.1], [a + w * 0.2, b + h / 2], [a - w * 0.4, b + h * 0.36]]), x, y));
  }
  const cracks = Array.from({ length: 18 }, (_, i) => {
    const [p, q, r] = [5 + rnd() * 4, 3 + rnd() * 2, 28 + rnd() * 8];
    return scattered((a, b) => `M${a.toFixed(1)} ${b.toFixed(1)}L${(a + p).toFixed(1)} ${(b + 10).toFixed(1)}L${(a + q).toFixed(1)} ${(b + 19).toFixed(1)}L${(a + 9).toFixed(1)} ${(b + r).toFixed(1)}`, ((i * 0.382 + 0.2) % 1) * FACE.width, ((i + rnd()) / 18) * FACE.height).join('');
  }).join('');
  return [
    sheet(rr(-200, -200, FACE.width + 400, FACE.height + 400, 0), ROCK[1], { lift: 1, shadow: 0, rim: 0, shade: 0, grain: 0.2 }),
    sheet(blocks[0], ROCK[2], { lift: 2.6 }),
    sheet(blocks[1], ROCK[0], { lift: 2.4 }),
    sheet(blocks[2], ROCK[3], { lift: 1.6, shadow: 0.2 }),
    line(cracks, '#5d4a40', 1.6, 0.45),
  ];
}
/** Its edge over the sea, repeating up: the darker rock, and the face's own edge fading into it. */
const EDGE = 520;
function edge() {
  const rnd = random(3);
  const strip = (x, jag, right) => {
    const points = Array.from({ length: 13 }, (_, i) => [x + (rnd() - 0.5) * jag, i * 40 + (rnd() - 0.5) * 12]);
    const all = [-1, 0, 1].flatMap((k) => points.map(([a, b]) => [a, b + k * EDGE]));
    return polygon([...all, [right, 2 * EDGE], [right, -EDGE]]);
  };
  const outer = sheet(strip(26, 26, 112), ROCK[0], { lift: 8, shadow: 0.36, grain: 0.2 });
  const inner = sheet(strip(70, 30, 150), ROCK[1], { lift: 5, shadow: 0.36, grain: 0.2 });
  return [
    raw(
      `<g mask="url(#fade)">${outer.body}${inner.body}</g>`,
      `${outer.defs}${inner.defs}<linearGradient id="out" x1="0" x2="1" y1="0" y2="0"><stop offset=".62" stop-color="#fff"/><stop offset=".92" stop-color="#000"/></linearGradient><mask id="fade" maskUnits="userSpaceOnUse" x="0" y="-200" width="130" height="${EDGE + 400}"><rect x="0" y="-200" width="130" height="${EDGE + 400}" fill="url(#out)"/></mask>`,
    ),
  ];
}

const thrift = (x, y, s, colour = ['#f28cb0', '#d6608c']) =>
  place(
    [
      sheet(Array.from({ length: 9 }, (_, i) => leaf((i - 4) * 2.6, 0, 13 + ((i * 7) % 5), 3, -1.57 + (i - 4) * 0.16)), ['#7fae62', '#558447'], { lift: 1.6 }),
      line('M-6 -6L-9 -17M0 -7L0 -21M6 -6L9 -16', '#5d8a4a', 1.2),
      sheet([[-9, -19], [0, -23], [9, -18]].flatMap(([a, b]) => [disc(a, b, 4), disc(a - 3, b + 1.4, 2.6), disc(a + 3, b + 1.4, 2.6)]), colour, { lift: 1.8 }),
    ],
    x,
    y,
    s,
  );
/** A ledge from a to b, its number's disc at (at, 46): grass on top, and thrift on some. */
function ledge(seed, a, b, at, read, flowers) {
  const rnd = random(seed);
  const j = () => (rnd() - 0.5) * 7;
  const mid = (a + b) / 2;
  const top = 24;
  return [
    sheet(polygon([[a + 3, top + 3], [a + 26, top + j() * 0.3], [mid, top + 1], [b - 22, top + j() * 0.3], [b - 2, top + 4], [b + 2 + j(), top + 18], [b - 20 + j(), 62], [mid + 22, 72 + j()], [mid - 28, 71 + j()], [a + 18 + j(), 60], [a - 2 + j(), top + 19]]), read ? ['#dccaae', '#a48d76'] : ['#d6cfc4', '#a79f95'], { lift: 7, shadow: 0.46, grain: 0.2 }),
    sheet(polygon([[a + 1, top + 3], [a + 26, top - 3], [mid, top - 2], [b - 22, top - 3], [b, top + 4], [b - 24, top + 7], [mid + 14, top + 5], [mid - 30, top + 8], [a + 24, top + 6]]), read ? ['#9cc36f', '#78a352'] : ['#bfcbb0', '#a3b394'], { lift: 2 }),
    sheet(disc(at, 46, 23), read ? '#c98a4e' : '#dfe3d2', { lift: 3 }),
    sheet(disc(at, 46, 19), read ? ['#fff6df', '#f1dfb8'] : ['#f3f1e4', '#dfe3d2'], { lift: 1.2 }),
    ...(flowers ? [thrift(b - 9, top + 1, 0.8)] : []),
  ];
}
const ledges = (name, read) => ({
  [`ledge${name}`]: { width: 188, height: 92, draw: () => ledge(18, 14, 174, 94, read, false) },
  [`ledge-thrift${name}`]: { width: 188, height: 92, draw: () => ledge(44, 14, 174, 94, read, true) },
  [`ledge-top${name}`]: { width: 262, height: 92, draw: () => ledge(70, 14, 248, 109, read, false) },
});

/** The clifftop's turf, its lip hanging over: x = 0 is where the rounded end joins the part that repeats. */
const TOP = 416;
const lip = (x) => 66 + ((((x / 26) % 16) + 16) % 2 ? 9 : 0) + 3 * Math.sin((x / TOP) * Math.PI * 6);
function turf(end) {
  const from = -104;
  const drops = [];
  for (let x = 650; x >= from; x -= 26) drops.push(`L${x} ${lip(x).toFixed(1)}`);
  const start = end ? `M-114 60C-118 46 -100 38 -60 38L650 38` : 'M-104 38L650 38';
  const rnd = random(5);
  const blades = Array.from({ length: 68 }, (_, i) => [i * 6.12, rnd() * 4, 11 + rnd() * 9, (rnd() - 0.5) * 0.8]).flatMap(([x, y, l, a]) => [-TOP, 0, TOP].map((d) => x + d).filter((v) => v > (end ? -100 : -104) && v < 520).map((v) => leaf(v, 43 + y, l, 3.4, -1.57 + a)));
  return [sheet(`${start}${drops.join('')}Z`, TURF, { lift: 6 }), sheet(blades, ['#a4d077', '#73ad58'], { lift: 1.8 })];
}

/** The lighthouse, its foot at (100, 224). */
function lighthouse() {
  const body = polygon([[79, 224], [121, 224], [113, 96], [87, 96]]);
  const RED = ['#e2604a', '#bf4236'];
  const IRON = ['#5b6778', '#434d5c'];
  return [
    glow('lamp', 100, 74, 72, '#fff0b0', 0.62),
    sheet(body, WHITE, { lift: 6 }),
    clip('tower', body, [sheet([rr(70, 190, 60, 22, 1), rr(70, 146, 60, 22, 1), rr(70, 102, 60, 20, 1)], RED, { lift: 1.2 })]),
    sheet(rr(82, 90, 36, 8, 2), IRON, { lift: 3 }),
    sheet(rr(90, 68, 20, 23, 3), ['#fff3b0', '#ffcf5e'], { lift: 2 }),
    sheet('M85 70C88 54 112 54 115 70Z', RED, { lift: 3 }),
    sheet(rr(94, 204, 12, 20, 5), IRON, { lift: 1 }),
  ];
}

/* The nest, its middle at (56, 40) -------------------------------------------------------------- */

const twigs = (n, seed, y, w) => {
  const rnd = random(seed);
  const d = Array.from({ length: n }, () => {
    const [x, b, a, l] = [56 + (rnd() - 0.5) * w, y + (rnd() - 0.5) * 11, (rnd() - 0.5) * 0.7, 11 + rnd() * 12];
    return `M${(x - Math.cos(a) * l).toFixed(1)} ${(b - Math.sin(a) * l).toFixed(1)}L${(x + Math.cos(a) * l).toFixed(1)} ${(b + Math.sin(a) * l).toFixed(1)}`;
  });
  return line(d.join(''), ['#8a6238', '#c99a5c', '#a87a48'][seed % 3], 2.4);
};
const nest = () => [
  sheet('M8 13C18 22 94 22 104 13C104 30 84 35 56 35C28 35 8 30 8 13Z', ['#c0905a', '#8f6538'], { lift: 4 }),
  twigs(15, 3, 24, 66),
  twigs(15, 4, 25, 66),
  twigs(13, 5, 22, 62),
];
const HEART = 'M0 9C-14 -1 -11 -12 -4 -11C-1 -11 0 -8 0 -6C0 -8 1 -11 4 -11C11 -12 14 -1 0 9Z';

/* The sea ------------------------------------------------------------------------------------------ */

/** A row of waves with its white edge. */
const waves = (width, y, step, height, seed, colour) => [row(width, y - 5, step, height + 3, 300, seed, ['#ffffff', '#dff1f2'], { lift: 3, shadow: 0.24 }), row(width, y + 4, step, height, 300, seed, colour, { shadow: 0.2 })];
/** Spray where a wave breaks, its foot at (106, 104). */
function splash() {
  const rnd = random(2);
  const [x, y, s] = [106, 104, 1.05];
  const up = Array.from({ length: 9 }, (_, i) => {
    const a = -1.57 + (i - 4) * 0.27;
    const l = (34 + rnd() * 34) * s;
    const [c, q, w, bx] = [Math.cos(a), Math.sin(a), 8 * s, x + (i - 4) * 7 * s];
    const at = (u, v) => `${(bx + c * u - q * v).toFixed(1)} ${(y + q * u + c * v).toFixed(1)}`;
    return `M${at(0, -w * 0.5)}C${at(l * 0.5, -w * 0.5)} ${at(l * 0.7, -w)} ${at(l, -w)}C${at(l + w * 1.3, -w)} ${at(l + w * 1.3, w)} ${at(l, w)}C${at(l * 0.7, w)} ${at(l * 0.5, w * 0.5)} ${at(0, w * 0.5)}Z`;
  });
  const drops = Array.from({ length: 14 }, () => {
    const a = -1.57 + (rnd() - 0.5) * 2.2;
    const l = (44 + rnd() * 40) * s;
    return disc(x + Math.cos(a) * l, y + Math.sin(a) * l, (1.4 + rnd() * 2.8) * s);
  });
  return [sheet(up, ['#ffffff', '#cfeaf0'], { lift: 3 }), sheet(drops, ['#ffffff', '#d3ecf2'], { lift: 1.8 }), sheet(cloud(x, y + 4, 40, rnd), ['#ffffff', '#d9eff3'], { lift: 3.4 })];
}
/** The arch, standing out in the sea: 60 and 250 are the middles of its legs. */
const arch = () => [
  place(
    [
      sheet('M-78 700L-62 560C-58 520 -46 500 -20 494C20 486 40 486 74 490C112 496 122 520 120 560L124 700L94 700C98 630 92 552 40 546C-4 544 -26 590 -28 700Z', ['#e0d3c2', '#b9a898'], { lift: 5, grain: 0.14, ink: { d: 'M100 522L108 552M26 510L58 514M106 600L112 640M-56 580L-46 610', colour: '#5d4a40', width: 1.5, opacity: 0.4 } }),
      sheet('M-60 512C-40 488 30 480 78 488C104 492 120 504 125 520C96 504 60 502 34 504C6 504 -40 506 -60 512Z', ['#9cc36f', '#78a352'], { lift: 3 }),
      thrift(46, 488, 0.8),
      thrift(92, 496, 0.7),
      thrift(-14, 492, 0.7),
    ],
    90,
    -456,
  ),
];
const rock = () => [
  place(
    [
      sheet(polygon([[52, 790], [64, 742], [92, 722], [136, 716], [176, 724], [202, 748], [214, 790]]), ['#a08a78', '#75614f'], { lift: 7, grain: 0.2 }),
      sheet(polygon([[82, 728], [96, 719], [138, 713], [170, 720], [182, 729], [150, 730], [116, 733]]), ['#8fb56a', '#6d964c'], { lift: 2 }),
    ],
    -42,
    -704,
  ),
];
const stack = (x, base, w, h, colour) => [
  sheet(polygon([[x - w / 2, base], [x - w * 0.42, base - h * 0.4], [x - w * 0.34, base - h * 0.8], [x - w * 0.2, base - h], [x + w * 0.2, base - h * 0.97], [x + w * 0.34, base - h * 0.7], [x + w * 0.44, base - h * 0.3], [x + w / 2, base]]), colour, { lift: 4 }),
  sheet(polygon([[x - w * 0.26, base - h * 0.96], [x - w * 0.18, base - h - 4], [x + w * 0.2, base - h - 1], [x + w * 0.26, base - h * 0.9]]), ['#a9c98a', '#86ab68'], { lift: 1.6 }),
];

export const PICTURES = {
  sky: skyPicture(1000, [[0, '#58a7d2'], [0.45, '#a9dae5'], [0.8, '#f8ecd0'], [1, '#f8ecd0']]),
  sun: sunPicture(126),
  cloud: { width: 92, height: 50, draw: () => [puff(45, 27, 40, 3, ['#ffffff', '#e6eef2'], 5)] },
  sea: { width: 640, height: 300, tile: 'x', backdrop: true, draw: () => [row(640, 14, 64, 8, 370, 2, ['#5fb2c2', '#3b8fae'], { lift: 3 })] },
  stacks: { width: 100, height: 116, draw: () => [...stack(32, 104, 42, 88, ['#c3c6c4', '#a5adb1']), ...stack(79, 110, 24, 48, ['#b5bbbd', '#98a3a9'])] },
  arch: { width: 226, height: 246, draw: arch },
  face: { ...FACE, tile: 'xy', draw: face },
  edge: { width: 130, height: EDGE, tile: 'y', draw: edge },
  'turf-end': { width: 130, height: 96, draw: () => [place(turf(true), 130, 0), thrift(68, 42, 1)] },
  turf: { width: TOP, height: 96, tile: 'x', draw: () => [...turf(false), ...around(TOP, (d) => [thrift(34 + d, 41, 1.1), thrift(138 + d, 40, 1), thrift(300 + d, 41, 0.7, ['#fff6e0', '#ecd59a']), thrift(236 + d, 41, 0.8)])] },
  lighthouse: { width: 200, height: 236, draw: lighthouse },
  ...ledges('', true),
  ...ledges('-pale', false),
  'waves-1': { width: 640, height: 128, tile: 'x', backdrop: true, draw: () => waves(640, 24, 64, 12, 4, ['#4fa9bd', '#2f86a6']) },
  'waves-2': { width: 624, height: 110, tile: 'x', backdrop: true, draw: () => [...waves(624, 24, 52, 12, 7, ['#3f98b2', '#23729a']), ...waves(624, 66, 78, 14, 3, ['#2f83a6', '#1b5f88'])] },
  splash: { width: 212, height: 126, draw: splash },
  rock: { width: 184, height: 90, draw: rock },
  puffin: { width: 104, height: 104, draw: () => [cutOut(group(puffin(), 'translate(46 88) scale(0.92)'), 104, 104)] },
  mate: { width: 80, height: 82, draw: () => [place(puffin(), 44, 76, 0.86, -1)] },
  chick: { width: 48, height: 44, draw: () => [place(chick(), 26, 36, 0.95, -1)] },
  nest: { width: 112, height: 46, draw: nest },
  hearts: { width: 40, height: 44, draw: () => [place([sheet(HEART, ['#f28c9c', '#d95570'], { lift: 2 })], 13, 30, 0.8), place([sheet(HEART, ['#f28c9c', '#d95570'], { lift: 2 })], 25, 12, 0.55)] },
  gull: flight('gull'),
  gannet: flight('gannet'),
  'booby-flying': flight('booby'),
  dive: { width: 40, height: 152, draw: () => [place(diving(), 19, 112, 0.6, 1, 4)] },
  booby: { width: 62, height: 78, draw: () => [place(booby(), 30, 56, 0.72)] },
  'close-spray': { width: 300, height: 260, blur: 6, soft: true, draw: () => [sheet([disc(170, 150, 74), disc(222, 98, 56), disc(110, 184, 54), disc(140, 64, 10), disc(182, 34, 7), disc(92, 100, 8)], ['#ffffff', '#e4f4f6'], { lift: 3, shadow: 0 })] },
  'close-grass': { width: 260, height: 260, blur: 6, soft: true, draw: () => [sheet(Array.from({ length: 9 }, (_, i) => leaf(218 - i * 14, 250, 200 - i * 15, 21, -1.62 - i * 0.09)), ['#6fae5b', '#3f7d47'], { lift: 3, shadow: 0 })] },
};
