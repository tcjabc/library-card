/** The shapes the paper pictures are cut from: path strings of absolute "x y" pairs. */
import { n1 } from './paper.mjs';

const TURN = Math.PI * 2;

/** A smooth closed curve through some points. */
export function smooth(points) {
  const n = points.length;
  let d = `M${n1(points[0][0])} ${n1(points[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [points[(i - 1 + n) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]];
    d += `C${n1(p1[0] + (p2[0] - p0[0]) / 6)} ${n1(p1[1] + (p2[1] - p0[1]) / 6)} ${n1(p2[0] - (p3[0] - p1[0]) / 6)} ${n1(p2[1] - (p3[1] - p1[1]) / 6)} ${n1(p2[0])} ${n1(p2[1])}`;
  }
  return `${d}Z`;
}

export const polygon = (points) => `M${points.map((p) => `${n1(p[0])} ${n1(p[1])}`).join('L')}Z`;

export function disc(x, y, r) {
  const k = r * 0.552;
  return `M${n1(x - r)} ${n1(y)}C${n1(x - r)} ${n1(y - k)} ${n1(x - k)} ${n1(y - r)} ${n1(x)} ${n1(y - r)}C${n1(x + k)} ${n1(y - r)} ${n1(x + r)} ${n1(y - k)} ${n1(x + r)} ${n1(y)}C${n1(x + r)} ${n1(y + k)} ${n1(x + k)} ${n1(y + r)} ${n1(x)} ${n1(y + r)}C${n1(x - k)} ${n1(y + r)} ${n1(x - r)} ${n1(y + k)} ${n1(x - r)} ${n1(y)}Z`;
}

/** A pointed leaf from (x, y), `length` long at `angle`. */
export function leaf(x, y, length, width, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const at = (u, v) => `${n1(x + c * u - s * v)} ${n1(y + s * u + c * v)}`;
  return `M${at(0, 0)}C${at(length * 0.2, -width * 0.75)} ${at(length * 0.62, -width * 0.7)} ${at(length, 0)}C${at(length * 0.62, width * 0.7)} ${at(length * 0.2, width * 0.75)} ${at(0, 0)}Z`;
}

/** A leaf's middle vein, as an ink line. */
function vein(x, y, length, angle, from, to) {
  const c = Math.cos(angle) * length;
  const s = Math.sin(angle) * length;
  return `M${n1(x + c * from)} ${n1(y + s * from)}L${n1(x + c * to)} ${n1(y + s * to)}`;
}

/** Pointed leaves fanned round a pad, cut as one sheet: { paths, veins }. */
export function fan(cx, cy, rx, ry, count, rnd, { reach = 1, width = 0.42 } = {}) {
  const paths = [smooth(Array.from({ length: 10 }, (_, i) => [cx + Math.cos((i / 10) * TURN) * rx * 0.62, cy + Math.sin((i / 10) * TURN) * ry * 0.62]))];
  let veins = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + (rnd() - 0.5) * 0.5) / count) * TURN;
    const x = cx + Math.cos(a) * rx * 0.42;
    const y = cy + Math.sin(a) * ry * 0.42;
    const length = Math.hypot(Math.cos(a) * rx, Math.sin(a) * ry) * 0.72 * reach * (0.85 + rnd() * 0.35);
    const angle = Math.atan2(Math.sin(a) * ry * 1.05, Math.cos(a) * rx);
    paths.push(leaf(x, y, length, length * width, angle));
    veins += vein(x, y, length, angle, 0.35, 0.85);
  }
  return { paths, veins };
}

/** Leaves in pairs along a curve (a hanging spray, a fern frond): { paths, veins, stem }. */
export function sprig([x0, y0], [cx, cy], [x1, y1], pairs, size, { width = 0.4, open = 0.85 } = {}) {
  const paths = [];
  let veins = '';
  for (let i = 0; i <= pairs; i++) {
    const t = 0.12 + (0.88 * i) / pairs;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const along = Math.atan2(2 * u * (cy - y0) + 2 * t * (y1 - cy), 2 * u * (cx - x0) + 2 * t * (x1 - cx));
    const length = size * (1 - 0.55 * t ** 1.6) * (i === pairs ? 1.05 : 1);
    for (const side of i === pairs ? [0] : [-1, 1]) {
      paths.push(leaf(x, y, length, length * width, along + side * open));
      veins += vein(x, y, length, along + side * open, 0, 0.8);
    }
  }
  return { paths, veins, stem: `M${n1(x0)} ${n1(y0)}Q${n1(cx)} ${n1(cy)} ${n1(x1)} ${n1(y1)}` };
}

/** The same shape facing the other way, in a picture `width` wide. */
export const mirror = (path, width) => path.replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_, x, y) => `${n1(width - x)} ${y}`);

/** The trunk's wandering edge: repeats every `period`, so tiles join. */
const wander = (y, period, size, phase) =>
  size * (Math.sin((y / period) * TURN + phase) + 0.45 * Math.sin((y / period) * TURN * 2 + phase * 2.3) + 0.2 * Math.sin((y / period) * TURN * 3 + phase * 1.7));

export function barkStrip(left, right, y0, y1, period, phase) {
  const a = [];
  const b = [];
  for (let y = y0; y <= y1; y += 8) {
    a.push([left + wander(y, period, 2.3, phase), y]);
    b.unshift([right + wander(y, period, 2.3, phase + 1.9), y]);
  }
  return polygon([...a, ...b]);
}

/** A slit in the bark, or a sliver of it: pointed at both ends. */
export const sliver = (x, y, height, width, lean = 0) =>
  `M${n1(x)} ${n1(y)}C${n1(x + width)} ${n1(y + height * 0.3)} ${n1(x + width + lean)} ${n1(y + height * 0.7)} ${n1(x + lean)} ${n1(y + height)}C${n1(x - width * 0.8 + lean)} ${n1(y + height * 0.7)} ${n1(x - width * 0.8)} ${n1(y + height * 0.3)} ${n1(x)} ${n1(y)}Z`;

/** Rounded hills from x0 to x1 down to `base`, repeating every `period` (a multiple of `step`). */
export function hills(y, x0, x1, step, height, base, period, seed) {
  let d = `M${x0} ${base}L${x0} ${y}`;
  for (let x = x0; x < x1; x += step) {
    const k = Math.round((((x % period) + period) % period) / step);
    const h = height * (0.6 + 0.8 * Math.abs(Math.sin((k + 1) * 12.9898 + seed)));
    d += `C${n1(x + step * 0.2)} ${n1(y - h)} ${n1(x + step * 0.8)} ${n1(y - h)} ${x + step} ${y}`;
  }
  return `${d}L${x1} ${y}L${x1} ${base}Z`;
}

export function cloud(x, y, size, rnd) {
  const paths = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5;
    const up = Math.sin(t * Math.PI);
    return disc(x + (t - 0.5) * size * 1.7, y - up * size * 0.28 + (rnd() - 0.5) * size * 0.06, size * (0.2 + up * 0.22));
  });
  const r = size * 0.19;
  return [...paths, polygon([[x - size * 0.85, y - r], [x + size * 0.85, y - r], [x + size * 0.85, y + r], [x - size * 0.85, y + r]])];
}

/** A fir with cut tiers. */
export function fir(x, base, height, width, tiers) {
  const w0 = width * 0.04;
  const paths = [polygon([[x - w0, base], [x + w0, base], [x + w0, base - height * 0.5], [x - w0, base - height * 0.5]])];
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = base - height * 0.1 - t * height * 0.72;
    const w = width * 0.5 * (1 - t * 0.82);
    const h = height * 0.3 * (1 - t * 0.25);
    const teeth = 5;
    let d = `M${n1(x)} ${n1(y - h)}C${n1(x + w * 0.25)} ${n1(y - h * 0.5)} ${n1(x + w * 0.6)} ${n1(y - h * 0.2)} ${n1(x + w)} ${n1(y)}`;
    for (let j = 0; j < teeth; j++) {
      const a = x + w - ((j + 0.5) * 2 * w) / teeth;
      const b = x + w - ((j + 1) * 2 * w) / teeth;
      d += `C${n1(a + w * 0.12)} ${n1(y - h * 0.1)} ${n1(a)} ${n1(y - h * 0.12)} ${n1(a)} ${n1(y - h * 0.1)}C${n1(a - w * 0.1)} ${n1(y - h * 0.1)} ${n1(b + w * 0.05)} ${n1(y - 2)} ${n1(b)} ${n1(y)}`;
    }
    paths.push(`${d}C${n1(x - w * 0.6)} ${n1(y - h * 0.2)} ${n1(x - w * 0.25)} ${n1(y - h * 0.5)} ${n1(x)} ${n1(y - h)}Z`);
  }
  return paths;
}
