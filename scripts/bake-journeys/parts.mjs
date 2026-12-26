/** Paper pieces more than one journey's pictures are made of. As shapes.mjs: path strings of absolute "x y" pairs, or sheets. */
import { group, n1, random, sheet } from './paper.mjs';
import { cloud, disc, hills, smooth } from './shapes.mjs';

/** An ellipse; `back` winds the other way, so it cuts a hole. */
export function ell(x, y, rx, ry = rx, back = false) {
  const k = 0.552;
  const v = back ? -1 : 1;
  const at = (a, b) => `${n1(a)} ${n1(b)}`;
  return `M${at(x - rx, y)}C${at(x - rx, y - v * ry * k)} ${at(x - rx * k, y - v * ry)} ${at(x, y - v * ry)}C${at(x + rx * k, y - v * ry)} ${at(x + rx, y - v * ry * k)} ${at(x + rx, y)}C${at(x + rx, y + v * ry * k)} ${at(x + rx * k, y + v * ry)} ${at(x, y + v * ry)}C${at(x - rx * k, y + v * ry)} ${at(x - rx, y + v * ry * k)} ${at(x - rx, y)}Z`;
}

/** A rectangle with round corners; `back` cuts a hole. */
export function rr(x, y, w, h, radius, back = false) {
  const r = Math.min(radius, w / 2, h / 2);
  const k = r * 0.45;
  const at = (a, b) => `${n1(a)} ${n1(b)}`;
  return back
    ? `M${at(x, y + r)}L${at(x, y + h - r)}C${at(x, y + h - k)} ${at(x + k, y + h)} ${at(x + r, y + h)}L${at(x + w - r, y + h)}C${at(x + w - k, y + h)} ${at(x + w, y + h - k)} ${at(x + w, y + h - r)}L${at(x + w, y + r)}C${at(x + w, y + k)} ${at(x + w - k, y)} ${at(x + w - r, y)}L${at(x + r, y)}C${at(x + k, y)} ${at(x, y + k)} ${at(x, y + r)}Z`
    : `M${at(x, y + r)}C${at(x, y + k)} ${at(x + k, y)} ${at(x + r, y)}L${at(x + w - r, y)}C${at(x + w - k, y)} ${at(x + w, y + k)} ${at(x + w, y + r)}L${at(x + w, y + h - r)}C${at(x + w, y + h - k)} ${at(x + w - k, y + h)} ${at(x + w - r, y + h)}L${at(x + r, y + h)}C${at(x + k, y + h)} ${at(x, y + h - k)} ${at(x, y + h - r)}Z`;
}

/** Plain SVG among the sheets. */
export const raw = (body, defs = '') => ({ defs, body, shape: '' });

/** Parts moved, turned and scaled (`flip` -1 mirrors them). */
export const place = (parts, x, y, s = 1, flip = 1, turn = 0) => group(parts, `translate(${n1(x)} ${n1(y)}) rotate(${turn}) scale(${s * flip} ${s})`);

/** Repeats of something every `period`, enough to cover a tile and its margins. */
export const around = (period, draw) => [-1, 0, 1].flatMap((k) => draw(k * period));

/** A sky from top to bottom: a narrow strip the page stretches over the view. */
export const skyPicture = (height, stops) => ({
  width: 16,
  height,
  draw: () => [
    raw(
      `<rect width="16" height="${height}" fill="url(#sky)"/>`,
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`,
    ),
  ],
  backdrop: true,
  lossless: true,
});

/** A soft light, for lamps and moons. */
export const glow = (id, x, y, r, colour, opacity = 0.6) =>
  raw(`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`, `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`);

/** Twisted rope along a path. */
export const rope = (d, width = 2.4, colour = '#8a5a34') =>
  raw(
    `<path d="${d}" transform="translate(1 2)" fill="none" stroke="#1d2b22" stroke-opacity=".28" stroke-width="${width}"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#e8c48c" stroke-width="${n1(width * 0.4)}" stroke-dasharray="3 4"/>`,
  );

/** One solid paper cloud. */
export const puff = (x, y, size, seed, fill = ['#ffffff', '#e6eef0'], lift = 6) => sheet(cloud(x, y, size, random(seed)), fill, { lift, shadow: 0.26, grain: 0.08 });

/** A band of cloud right across a tile, `height` thick from `y`, with rounded tops and undersides. */
export function cloudBand(width, y, height, step, size, seed, fill, options = {}) {
  const rnd = random(seed);
  const lumps = Array.from({ length: width / step }, (_, i) => ({ x: (i + 0.5) * step, up: size * (0.8 + rnd() * 0.5), down: size * (0.7 + rnd() * 0.4) }));
  const paths = around(width, (dx) => lumps.flatMap((l) => (l.x + dx < -140 || l.x + dx > width + 140 ? [] : [disc(l.x + dx, y + size * 0.3, l.up), disc(l.x + dx + step * 0.4, y + height - size * 0.3, l.down)])));
  return sheet([...paths, `M-140 ${y}L${width + 140} ${y}L${width + 140} ${y + height}L-140 ${y + height}Z`], fill, { lift: 7, shadow: 0.26, grain: 0.08, ...options });
}

/** A row of rounded hills or cloud tops across a tile `width` wide, down to `base`. */
export const row = (width, y, step, height, base, seed, fill, options = {}) => sheet(hills(y, -Math.ceil(80 / step) * step, width + Math.ceil(80 / step) * step, step, height, base + 70, width, seed), fill, { lift: 6, shadow: 0.26, grain: 0.08, ...options });

/* The chain -------------------------------------------------------------------- */

/**
 * Two small links, one flat and one edge on, `CHAIN` px long: repeated between one book's big link and
 * the next, however far apart they are.
 */
export const CHAIN = 44;
/** Each chain's paper: its links' light and dark sides. */
export const LINKS = {
  read: [['#f3cd77', '#c98f35'], ['#dca54a', '#a8702a']],
  unread: [['#e6e9e0', '#b9c4c0'], ['#cdd5cf', '#9fadab']],
  space: [['#cfc9f2', '#8f88cc'], ['#aca5de', '#7069b0']],
  deep: [['#a9c3c9', '#6d8d9b'], ['#87a5b0', '#557585']],
};
const LINK = { lift: 3.2, rim: 0.7, shade: 0.4 };

/** A book's big link, 72 x 86, its middle at (36, 42): its disc holds the number. */
export const bigLink = ([light], read) => ({
  width: 72,
  height: 86,
  draw: () => [
    sheet(rr(7, 7, 58, 70, 29) + rr(16, 16, 40, 52, 20, true), light, LINK),
    sheet(disc(36, 42, 23), read ? '#c98a4e' : '#dfe3d2', { lift: 3 }),
    sheet(disc(36, 42, 19), read ? ['#fff6df', '#f1dfb8'] : ['#f3f1e4', '#dfe3d2'], { lift: 1.2 }),
  ],
});
/** The small links between, 40 wide, repeating down. */
export const smallLinks = ([light, dark]) => ({
  width: 40,
  height: CHAIN,
  tile: 'y',
  draw: () => [
    ...around(CHAIN, (d) => [sheet(rr(15.5, d - 7, 9, 36, 4.5), dark, LINK)]),
    ...around(CHAIN, (d) => [sheet(rr(7, d + 15, 26, 36, 13) + rr(14, d + 22, 12, 22, 6, true), light, LINK)]),
  ],
});

/* The sky's things --------------------------------------------------------------- */

/** The paper sun, `size` across. */
export function sunPicture(size) {
  const s = size / 350;
  return {
    width: size,
    height: size,
    backdrop: true,
    draw: () =>
      [['#fdeec6', 162], ['#fbdc9a', 126], ['#f8c56e', 90], ['#f4ab52', 56]].map(([colour, r], i) => {
        const rnd = random(5 + i);
        const points = Array.from({ length: 26 }, (_, k) => {
          const a = (k / 26) * Math.PI * 2;
          const far = r * (1 + (k % 2 ? 0.035 : -0.02) + (rnd() - 0.5) * 0.02) * s;
          return [size / 2 + Math.cos(a) * far, size / 2 + Math.sin(a) * far];
        });
        return sheet(smooth(points), colour, { lift: 3, shadow: 0.16 });
      }),
  };
}
