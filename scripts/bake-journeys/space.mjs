/** What Rocket and Ladder to the Moon share out in space: stars, planets, a satellite, shooting stars. */
import { random, sheet } from './paper.mjs';
import { around, ell, place, raw, rr } from './parts.mjs';
import { disc, polygon, smooth } from './shapes.mjs';

export const STEEL = ['#dfe6ec', '#9fb0bf'];
export const RED = ['#e2604a', '#bf4236'];
export const CREAM = ['#fffaf0', '#e8dcc4'];
export const TEAL = ['#4f9f97', '#377c78'];
export const GOLD = ['#f3cd77', '#c98f35'];

export const line = (d, colour, width, opacity = 1) => raw(`<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-opacity="${opacity}"/>`);
/** Parts cut off at a shape's edge. */
export const clip = (id, d, parts) => ({
  defs: `<clipPath id="${id}"><path d="${d}"/></clipPath>${parts.map((p) => p.defs).join('')}`,
  body: `<g clip-path="url(#${id})">${parts.map((p) => p.body).join('')}</g>`,
  shape: '',
});

/** A sky of cut stars, repeating both ways. */
export function starTile(width, height, count, seed, colour = '#fff3cf') {
  const rnd = random(seed);
  const four = (x, y, r) => polygon(Array.from({ length: 8 }, (_, k) => [x + Math.cos(k * 0.785) * (k % 2 ? r * 0.4 : r * 1.5), y + Math.sin(k * 0.785) * (k % 2 ? r * 0.4 : r * 1.5)]));
  const big = Array.from({ length: count }, () => [rnd() * width, rnd() * height, 1.5 + rnd() * 2.3]);
  const small = Array.from({ length: count * 2 }, () => [rnd() * width, rnd() * height, 0.7 + rnd() * 0.8]);
  const both = (list, shape) => around(width, (dx) => around(height, (dy) => list.map(([x, y, r]) => shape(x + dx, y + dy, r))));
  return [sheet(both(small, disc), '#dcd8ff', { lift: 0.4, shadow: 0 }), sheet(both(big, four), colour, { lift: 1.3, shadow: 0.2 })];
}

/** A planet round (x, y): bands [from, height, colour] in shares of it, and a ring in front if it has one. */
export function planet(id, x, y, r, paper, bands = [], ring) {
  const d = disc(x, y, r);
  const hoop = () => [
    sheet(ell(0, 0, r * 1.75, r * 0.42) + ell(0, 0, r * 1.32, r * 0.25, true), ring, { lift: 3 }),
    line(`M${-r * 1.53} 0C${-r * 1.53} ${r * 0.45} ${r * 1.53} ${r * 0.45} ${r * 1.53} 0`, '#fff6e0', 1.4, 0.5),
  ];
  const across = (y0, k, t) => Array.from({ length: 7 }, (_, i) => [x - r * 1.2 + i * r * 0.4, y0 + Math.sin(i * 1.4 + k + t * 9) * r * 0.05]);
  return [
    ...(ring ? [place(hoop(), x, y, 1, 1, -16)] : []),
    sheet(d, paper, { lift: 5 }),
    ...(bands.length
      ? [clip(id, d, bands.map(([t, h, colour]) => sheet(smooth([...across(y - r + t * 2 * r, 0, t), ...across(y - r + (t + h) * 2 * r, 1, t).reverse()]), colour, { lift: 1.8, shadow: 0.25 })))]
      : []),
    // The near half of the ring.
    ...(ring ? [place([clip(`${id}-ring`, `M${-r * 2} 0L${r * 2} 0L${r * 2} ${r}L${-r * 2} ${r}Z`, hoop())], x, y, 1, 1, -16)] : []),
  ];
}

export function asteroid(x, y, r, seed, paper = ['#a58fb0', '#6d5c86']) {
  const rnd = random(seed);
  const points = Array.from({ length: 10 }, (_, k) => {
    const far = r * (0.82 + rnd() * 0.34);
    return [x + Math.cos(k * 0.6283) * far * 1.12, y + Math.sin(k * 0.6283) * far * 0.92];
  });
  return [
    sheet(smooth(points), paper, { lift: Math.min(5, 2 + r * 0.1) }),
    sheet([disc(x - r * 0.35, y - r * 0.2, r * 0.22), disc(x + r * 0.35, y + r * 0.12, r * 0.17), disc(x - r * 0.05, y + r * 0.42, r * 0.13)], ['#66557e', '#7c6a94'], { lift: 0.8, shadow: 0, rim: 0.15, shade: 0.5 }),
  ];
}

export function satellite(x, y, s, turn = 0) {
  const cell = (a) => sheet(rr(a, -15, 46, 30, 3), ['#4f86c6', '#2f5d9c'], { lift: 3, ink: { d: `M${a + 15} -14L${a + 15} 14M${a + 31} -14L${a + 31} 14M${a + 1} 0L${a + 45} 0`, colour: '#dbe9ff', width: 1.2, opacity: 0.6 } });
  return place(
    [
      sheet(rr(-24, -3, 48, 6, 2), STEEL, { lift: 1.4 }),
      cell(-70),
      cell(24),
      sheet(rr(-16, -20, 32, 40, 6), GOLD, { lift: 4 }),
      sheet(rr(-16, -6, 32, 8, 1), CREAM, { lift: 1 }),
      sheet('M-14 -24C-12 -36 12 -36 14 -24Z', STEEL, { lift: 2.4 }),
      line('M0 -33L0 -42', '#dfe6ec', 2),
      sheet(disc(0, -43, 3), RED, { lift: 1 }),
    ],
    x,
    y,
    s,
    1,
    turn,
  );
}

/** A shooting star, its trail in three cut strips going back to the right. */
export const shooting = (x, y, s, turn = 0, warm = true) =>
  place(
    [
      sheet('M0 -9C40 -8 100 -4 170 0C100 4 40 8 0 9Z', warm ? ['#f7a84e', '#ef8f3c'] : ['#8fb6ff', '#7898ec'], { lift: 2, across: true, shadow: 0.2 }),
      sheet('M0 -5.5C34 -5 76 -3 120 0C76 3 34 5 0 5.5Z', warm ? '#ffd069' : '#c6dcff', { lift: 1.2, shadow: 0.15 }),
      sheet('M0 -2.6L64 0L0 2.6Z', '#fff8e0', { lift: 0.6, shadow: 0 }),
      sheet(smooth(Array.from({ length: 10 }, (_, k) => [Math.cos(k * 0.628 + 0.2) * (k % 2 ? 7 : 16), Math.sin(k * 0.628 + 0.2) * (k % 2 ? 7 : 16)])), ['#fff6d0', '#ffd55e'], { lift: 3 }),
    ],
    x,
    y,
    s,
    1,
    turn,
  );
export const SHOOTING = {
  'star-warm': { width: 120, height: 66, draw: () => [shooting(14, 52, 0.56, -26)] },
  'star-cool': { width: 96, height: 54, draw: () => [shooting(12, 42, 0.44, -26, false)] },
  satellite: { width: 110, height: 86, draw: () => [satellite(55, 46, 0.62, -18)] },
};
