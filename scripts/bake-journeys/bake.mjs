/**
 * npm run bake-journeys: bakes the journeys' paper art (each journey's own file, and stars.mjs for all of them) into the WebP files the app
 * ships, and each folder's pictures.json (sizes, for layout and for the developer page's totals). Run it by hand
 * after changing the art and commit what it writes; the normal build never bakes.
 *
 *   npm run bake-journeys              every picture
 *   npm run bake-journeys -- redwood         one journey's
 *   npm run bake-journeys -- redwood/crown   only these (pictures.json keeps the others)
 *   npm run bake-journeys -- --svg     also the SVG sources, into dev-dist/paper (not committed)
 */
import { existsSync, mkdirSync, readFileSync, rmSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { newPicture, svgDocument } from './paper.mjs';
import { PICTURES as BALLOON } from './balloon.mjs';
import { PICTURES as CLIFF } from './cliff.mjs';
import { PICTURES as LADDER } from './ladder.mjs';
import { PICTURES as OCEAN } from './ocean.mjs';
import { PICTURES as REDWOOD } from './redwood.mjs';
import { PICTURES as ROCKET } from './rocket.mjs';
import { PICTURES as TOWER } from './tower.mjs';
import { PICTURES as SKYSCRAPER } from './skyscraper.mjs';
import { PICTURES as STANDINS } from './standins.mjs';
import { PICTURES as SHARED } from './stars.mjs';

/** The two sizes shipped: 1.5 pixels per CSS px, and 2 (screens over 1.6: iPhone, iPad, and the G Pad, which reported 2x). */
const SCALES = [1.5, 2];
const PAPER = new URL('../../src/screens/journeys/paper/', import.meta.url);
/** Each folder of pictures: a journey's own, and what they all use. */
const SETS = { redwood: REDWOOD, balloon: BALLOON, ocean: OCEAN, rocket: ROCKET, ladder: LADDER, cliff: CLIFF, tower: TOWER, skyscraper: SKYSCRAPER, shared: SHARED, standins: STANDINS };
/** The children's stand-in pictures aren't a journey's: they're with the interface's own things. */
const FOLDERS = { standins: new URL('../../src/ui/standins/', import.meta.url) };
const SVG_OUT = new URL('../../dev-dist/paper/', import.meta.url);
const WEBP = { quality: 66, alphaQuality: 80, effort: 6, smartSubsample: true };
/** The backdrops, behind everything: smaller files, and softer is right there. */
const BACKDROP_WEBP = { ...WEBP, quality: 42, alphaQuality: 60 };
/** How far a tile is drawn past its edges, and the stretch over which its grain is blended (CSS px). */
const MARGIN = 64;
const BLEND = 40;

const render = (svg, width, height, scale) =>
  sharp(Buffer.from(svg), { density: 72 * scale, limitInputPixels: false, unlimited: true }).resize(Math.round(width * scale), Math.round(height * scale), { fit: 'fill' });

/**
 * Cuts a tile out of a picture drawn past its edges. The shapes come round again, but the grain
 * doesn't, so the last stretch before each joining edge fades into what lies just before the
 * opposite one: drawn between its neighbours, the tile has no seam.
 */
async function joinTile(image, picture, scale) {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = Math.round(MARGIN * scale);
  const w = Math.round(picture.width * scale);
  const h = Math.round(picture.height * scale);
  const blend = Math.round(BLEND * scale);
  // How much of the opposite side shows at i, over a tile n long.
  const share = (i, n, joins) => {
    const k = joins ? Math.max(0, (i - (n - blend)) / blend) : 0;
    return k * k * (3 - 2 * k);
  };
  const out = Buffer.alloc(w * h * 4);
  const at = (x, y) => ((y + m) * info.width + x + m) * 4;
  for (let y = 0; y < h; y++) {
    const v = share(y, h, picture.tile.includes('y'));
    for (let x = 0; x < w; x++) {
      const u = share(x, w, picture.tile.includes('x'));
      const parts = [[at(x, y), (1 - u) * (1 - v)]];
      if (u) parts.push([at(x - w, y), u * (1 - v)]);
      if (v) parts.push([at(x, y - h), (1 - u) * v]);
      if (u && v) parts.push([at(x - w, y - h), u * v]);
      // Colours weighted by their alpha, so a clear pixel's colour never bleeds in.
      let alpha = 0;
      const sum = [0, 0, 0];
      for (const [i, part] of parts) {
        const a = data[i + 3] * part;
        alpha += a;
        for (let c = 0; c < 3; c++) sum[c] += data[i + c] * a;
      }
      const o = (y * w + x) * 4;
      if (alpha) for (let c = 0; c < 3; c++) out[o + c] = Math.round(sum[c] / alpha);
      out[o + 3] = Math.round(alpha);
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } });
}

async function bakeOne(folder, out, name, picture, scale, svgToo) {
  const margin = picture.tile ? MARGIN : 0;
  newPicture(); // Drawing never waits, so pictures baked side by side don't share a count.
  const svg = svgDocument(picture.width, picture.height, picture.draw(), margin);
  if (svgToo) writeFileSync(new URL(`${folder}-${name}.svg`, SVG_OUT), svg);
  // Backdrops and out-of-focus pictures need fewer pixels; the page shows them at the same size.
  const pixels = picture.pixels ?? (picture.soft ? 0.5 : picture.backdrop ? 1 : scale);
  let image = render(svg, picture.width + margin * 2, picture.height + margin * 2, pixels);
  if (picture.tile) image = await joinTile(image, picture, pixels);
  if (picture.blur) image = image.blur(picture.blur * pixels);
  const file = fileURLToPath(new URL(`${name}@${pixels}x.webp`, out));
  const info = await image.webp(picture.lossless ? { lossless: true, effort: 6 } : picture.backdrop ? BACKDROP_WEBP : WEBP).toFile(file);
  return { file: `${name}@${pixels}x.webp`, bytes: statSync(file).size, pixels: info.width * info.height };
}

const args = process.argv.slice(2);
const svgToo = args.includes('--svg');
const only = args.filter((a) => !a.startsWith('--'));
const all = Object.entries(SETS).flatMap(([folder, pictures]) => [folder, ...Object.keys(pictures).map((name) => `${folder}/${name}`)]);
const unknown = only.filter((name) => !all.includes(name));
if (unknown.length) throw new Error(`No such picture: ${unknown.join(', ')}. There are: ${all.join(', ')}`);
if (svgToo) mkdirSync(SVG_OUT, { recursive: true });

/** A few at a time: quicker, without holding every big picture in memory at once. */
const AT_ONCE = 4;

async function bakeSet(folder, pictures) {
  const whole = !only.length || only.includes(folder);
  const waiting = Object.entries(pictures).filter(([name]) => whole || only.includes(`${folder}/${name}`));
  if (!waiting.length) return;
  const out = FOLDERS[folder] ?? new URL(`${folder}/`, PAPER);
  mkdirSync(out, { recursive: true });
  const listFile = new URL('pictures.json', out);
  const before = !whole && existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {};
  const baked = {};
  async function worker() {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [name, picture] = next;
      const files = {};
      for (const scale of SCALES) files[scale] = await bakeOne(folder, out, name, picture, scale, svgToo && scale === SCALES[0]);
      baked[name] = { width: picture.width, height: picture.height, ...(picture.spots && { spots: picture.spots }), files };
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  const list = Object.fromEntries(Object.keys(pictures).flatMap((name) => (baked[name] ?? before[name] ? [[name, baked[name] ?? before[name]]] : [])));
  writeFileSync(listFile, `${JSON.stringify(list, null, 2)}\n`);

  const used = new Set(Object.values(list).flatMap((p) => Object.values(p.files).map((f) => f.file)));
  for (const file of readdirSync(out)) if (file.endsWith('.webp') && !used.has(file)) rmSync(new URL(file, out));

  for (const scale of SCALES) {
    const sum = (key) => Object.values(list).reduce((n, p) => n + p.files[scale][key], 0);
    console.log(`${folder} at ${scale}x: ${Math.round(sum('bytes') / 1024)} KB to download, ${((sum('pixels') * 4) / 1048576).toFixed(1)} MB decoded.`);
  }
  for (const [name, p] of Object.entries(list)) console.log(`  ${name}: ${SCALES.map((s) => `${Math.round(p.files[s].bytes / 1024)} KB`).join(' / ')}`);
}

for (const [folder, pictures] of Object.entries(SETS)) await bakeSet(folder, pictures);
