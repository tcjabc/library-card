/**
 * "Well Done" written in stars, for the end of every paper journey (docs/journeys-paper-plan.md, "The
 * finish flow"): shared pictures, not one journey's own. The words are baked whole; only a few
 * separate glints twinkle over them, at `spots`.
 */
import { random, sheet } from './paper.mjs';
import { disc, polygon, smooth } from './shapes.mjs';

const TURN = Math.PI * 2;

/** A long four-pointed glint, and a round-cornered star. */
const glint = (x, y, r) => polygon(Array.from({ length: 8 }, (_, k) => [x + Math.cos((k / 8) * TURN) * (k % 2 ? r * 0.4 : r * 1.5), y + Math.sin((k / 8) * TURN) * (k % 2 ? r * 0.4 : r * 1.5)]));
const star = (x, y, r, turn) =>
  smooth(
    Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * TURN - Math.PI / 2 + turn;
      const q = k % 2 ? r * 0.52 : r;
      return [x + Math.cos(a) * q, y + Math.sin(a) * q];
    }),
  );

let glows = 0;
function glow(x, y, r, colour, opacity) {
  const id = `glow${++glows}`;
  return {
    defs: `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`,
    body: `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`,
    shape: '',
  };
}

/* The letters, 100 tall: each a width and its strokes, as close-set points. */
function line(...points) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    for (let t = 0; t <= 1; t += 0.02) out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
const arc = (x, y, rx, ry, from, to) =>
  Array.from({ length: 121 }, (_, i) => {
    const a = ((from + ((to - from) * i) / 120) / 360) * TURN;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });
const LETTERS = {
  W: [84, [line([0, 0], [20, 100], [42, 28], [64, 100], [84, 0])]],
  e: [58, [[...line([4, 68], [56, 68]), ...arc(30, 68, 28, 32, -14, -318)]]],
  l: [2, [line([1, 0], [1, 100])]],
  D: [66, [[...line([0, 100], [0, 0], [8, 0]), ...arc(8, 50, 56, 50, -90, 90), ...line([8, 100], [4, 100])]]],
  o: [58, [arc(29, 68, 28, 32, -90, 262)]],
  n: [50, [line([0, 38], [0, 100]), [...arc(25, 64, 25, 27, -168, 0), ...line([50, 66], [50, 100])]]],
};
const BETWEEN = 25;
/** From one star to the next along a stroke, at least. */
const GAP = 13;

function word(text, middle, top, scale) {
  const width = [...text].reduce((w, c) => w + LETTERS[c][0] + BETWEEN, -BETWEEN);
  let x = middle - (width * scale) / 2;
  const points = [];
  for (const c of text) {
    const mine = [];
    for (const stroke of LETTERS[c][1])
      for (const [a, b] of stroke) {
        const at = [x + a * scale, top + b * scale];
        if (mine.every((m) => Math.hypot(m[0] - at[0], m[1] - at[1]) >= GAP)) mine.push(at);
      }
    points.push(...mine);
    x += (LETTERS[c][0] + BETWEEN) * scale;
  }
  return points;
}

const WORDS = { width: 360, height: 296 };
const POINTS = [...word('Well', WORDS.width / 2, 18, 1.08), ...word('Done', WORDS.width / 2, 166, 1.02)];
const isBright = (i) => i % 5 === 2;
const COLOURS = [
  ['#fff8dc', '#ffe08a'],
  ['#ffe58c', '#f7b93e'],
  ['#ffffff', '#e9e4ff'],
];

function wellDone() {
  const rnd = random(77);
  const piles = COLOURS.map(() => []);
  const halos = [];
  const glints = [];
  POINTS.forEach(([x, y], i) => {
    const size = isBright(i) ? 9.2 : 7.2 + rnd() * 0.8;
    piles[i % 3 === 0 ? 0 : i % 7 === 3 ? 2 : 1].push(star(x, y, size, (rnd() - 0.5) * 0.7));
    if (!isBright(i)) return;
    halos.push(glow(x, y, 17, '#ffeeb0', 0.4));
    glints.push(glint(x, y, 4.4));
  });
  return [...halos, ...piles.map((paths, i) => sheet(paths, COLOURS[i], { lift: 2.4, rim: 0.8, shadow: 0.5, grain: 0.06 })), sheet(glints, '#ffffff', { lift: 0.4, shadow: 0, rim: 0 })];
}

/** Every other bright star twinkles: where, as shares of the words' box. */
const spots = POINTS.filter((_, i) => isBright(i))
  .filter((_, i) => i % 2 === 0)
  .map(([x, y]) => [Number((x / WORDS.width).toFixed(4)), Number((y / WORDS.height).toFixed(4))]);

const SKY = { width: 400, height: 270 };
function looseStars() {
  const rnd = random(12);
  const at = Array.from({ length: 46 }, () => [8 + rnd() * (SKY.width - 16), 8 + rnd() * (SKY.height - 16)]);
  return [
    sheet(at.slice(0, 26).map(([x, y]) => glint(x, y, 1.6 + rnd() * 2.2)), '#fff3cf', { lift: 1.2, shadow: 0.2 }),
    sheet(at.slice(26).map(([x, y]) => disc(x, y, 0.8 + rnd() * 0.8)), '#dcd8ff', { lift: 0.4, shadow: 0 }),
  ];
}

/** As redwood.mjs's list. The loose stars are small and few: one pixel per CSS px is enough. */
export const PICTURES = {
  'well-done': { ...WORDS, draw: wellDone, spots },
  twinkle: { width: 44, height: 44, draw: () => [glow(22, 22, 21, '#fff6cf', 0.9), sheet(glint(22, 22, 9), '#ffffff', { lift: 0.4, shadow: 0, rim: 0 })] },
  'sky-stars': { ...SKY, draw: looseStars, backdrop: true },
};
