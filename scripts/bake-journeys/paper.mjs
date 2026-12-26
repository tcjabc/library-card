/**
 * Cut paper as SVG (docs/journeys.md, "Paper art"): every sheet is one or more shapes with one
 * filter that gives it grain, a light cut edge, a dark far edge and two shadows. Only the bake
 * (bake.mjs) draws these; the app moves the baked pictures and never runs a filter.
 */

/** A repeatable random number source, so a picture bakes the same every time. */
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const n1 = (n) => Number(n.toFixed(1));

/** Counts a picture's sheets: their ids and grain seeds. Started again for each picture. */
let sheets = 0;
export function newPicture() {
  sheets = 0;
}

/** Every x, y pair in some paths. Paths here use absolute M, L and C with "x y" pairs only. */
function bounds(paths) {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const path of paths) {
    const v = path.match(/-?\d+\.?\d*/g).map(Number);
    for (let i = 0; i + 1 < v.length; i += 2) {
      box.x0 = Math.min(box.x0, v[i]);
      box.x1 = Math.max(box.x1, v[i]);
      box.y0 = Math.min(box.y0, v[i + 1]);
      box.y1 = Math.max(box.y1, v[i + 1]);
    }
  }
  return box;
}

/**
 * One sheet of paper. `fill` is a colour, or a list for a gradient down the sheet. Options:
 * lift (how far it stands off the sheet below: its shadow), rim and shade (the light and dark cut
 * edges), grain, fibre (the grain's frequency: "x y" stretches it, for wood), shadow (0 to 1; 0
 * for none), across (the gradient runs across), ink ({ d, colour, width, opacity }: fine lines
 * drawn on the sheet).
 */
export function sheet(paths, fill, options = {}) {
  const { lift = 4, rim = 0.62, shade = 0.28, grain = 0.17, fibre = '.55', shadow = 0.42, across = false, ink } = options;
  const list = [paths].flat();
  const id = ++sheets;
  const { x0, y0, x1, y1 } = bounds(list);
  const pad = lift * 3.2 + 4;
  const tint = '#1d2b22';
  // A wide sheet's gradient runs straight down: slanted, a tile's two ends would differ.
  const slant = x1 - x0 > 700 ? 0 : (x1 - x0) * 0.35;
  const gradient = Array.isArray(fill)
    ? `<linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="${n1(x0)}" y1="${n1(y0)}" x2="${n1(across ? x1 : x0 + slant)}" y2="${n1(across ? y0 : y1)}">${fill
        .map((c, i) => `<stop offset="${n1((i / (fill.length - 1)) * 100)}%" stop-color="${c}"/>`)
        .join('')}</linearGradient>`
    : '';
  const cast = (name, blur, dx, dy, opacity) =>
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${n1(blur)}"/><feOffset dx="${n1(dx)}" dy="${n1(dy)}" result="${name}o"/><feFlood flood-color="${tint}" flood-opacity="${opacity.toFixed(2)}"/><feComposite in2="${name}o" operator="in" result="${name}"/>`;
  const edge = (name, dx, dy, colour, opacity) =>
    `<feOffset in="SourceAlpha" dx="${dx}" dy="${dy}" result="${name}o"/><feComposite in="SourceAlpha" in2="${name}o" operator="out" result="${name}e"/><feFlood flood-color="${colour}" flood-opacity="${opacity}"/><feComposite in2="${name}e" operator="in" result="${name}"/>`;
  const defs =
    gradient +
    `<filter id="f${id}" filterUnits="userSpaceOnUse" x="${n1(x0 - pad)}" y="${n1(y0 - pad)}" width="${n1(x1 - x0 + pad * 2)}" height="${n1(y1 - y0 + pad * 2 + lift)}" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${fibre}" numOctaves="3" seed="${id % 97}"/><feColorMatrix values=".6 .6 0 0 -.1 .6 .6 0 0 -.1 .6 .6 0 0 -.1 0 0 0 0 1" result="noise"/>` +
    `<feComposite in="SourceGraphic" in2="noise" operator="arithmetic" k1="0" k2="1" k3="${grain}" k4="${-grain / 2}" result="grained"/><feComposite in="grained" in2="SourceAlpha" operator="in" result="face"/>` +
    edge('light', 0.77, 1.1, '#fff8e8', rim) +
    edge('dark', -0.77, -1.1, tint, shade) +
    (shadow ? cast('soft', lift * 0.9 + 0.4, lift * 0.35, lift * 0.95, shadow) + cast('near', lift * 0.22 + 0.3, lift * 0.1, lift * 0.3, shadow * 0.8) : '') +
    `<feMerge>${shadow ? '<feMergeNode in="soft"/><feMergeNode in="near"/>' : ''}<feMergeNode in="face"/><feMergeNode in="dark"/><feMergeNode in="light"/></feMerge></filter>`;
  const lines = ink
    ? `<path d="${ink.d}" fill="none" stroke="${ink.colour}" stroke-width="${ink.width ?? 1}" stroke-linecap="round" stroke-opacity="${ink.opacity ?? 0.32}"/>`
    : '';
  const shapes = `<g fill="${gradient ? `url(#g${id})` : fill}">${list.map((p) => `<path d="${p}"/>`).join('')}</g>`;
  return { defs, body: `<g filter="url(#f${id})">${shapes}${lines}</g>`, shape: list.map((p) => `<path d="${p}"/>`).join('') };
}

/** Sheets moved, turned or scaled together. */
export function group(parts, transform) {
  const join = (key) => parts.map((p) => p[key]).join('');
  return { defs: join('defs'), body: `<g transform="${transform}">${join('body')}</g>`, shape: `<g transform="${transform}">${join('shape')}</g>` };
}

/** A cream sheet cut round the whole of `part`, with a deeper shadow: the traveller stands out from the tree. */
export function cutOut(part, width, height) {
  const cast = (name, blur, dx, dy, opacity) =>
    `<feGaussianBlur in="cut" stdDeviation="${blur}"/><feOffset dx="${dx}" dy="${dy}" result="${name}o"/><feFlood flood-color="#1b1410" flood-opacity="${opacity}"/><feComposite in2="${name}o" operator="in" result="${name}"/>`;
  const defs =
    `<filter id="cream" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" color-interpolation-filters="sRGB">` +
    `<feMorphology in="SourceAlpha" operator="dilate" radius="1.9"/><feGaussianBlur stdDeviation="1.1"/><feComponentTransfer result="cut"><feFuncA type="linear" slope="5" intercept="-2"/></feComponentTransfer>` +
    `<feFlood flood-color="#fff6e0"/><feComposite in2="cut" operator="in" result="cream"/>` +
    `<feOffset in="cut" dx="-.6" dy="-.9" result="cuto"/><feComposite in="cut" in2="cuto" operator="out" result="cute"/><feFlood flood-color="#a98f68" flood-opacity=".7"/><feComposite in2="cute" operator="in" result="edge"/>` +
    cast('soft', 5, 4, 7, 0.52) +
    cast('near', 1.4, 1, 2, 0.4) +
    `<feMerge><feMergeNode in="soft"/><feMergeNode in="near"/><feMergeNode in="cream"/><feMergeNode in="edge"/></feMerge></filter>`;
  return { defs: defs + part.defs, body: `<g filter="url(#cream)">${part.shape}</g>${part.body}`, shape: part.shape };
}

/** The picture as an SVG document, with `margin` more drawn on every side (for joining tiles). */
export function svgDocument(width, height, parts, margin = 0) {
  const w = width + margin * 2;
  const h = height + margin * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${-margin} ${-margin} ${w} ${h}"><defs>${parts.map((p) => p.defs).join('')}</defs>${parts.map((p) => p.body).join('')}</svg>`;
}
