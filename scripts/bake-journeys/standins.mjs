/**
 * STAND-INS (1.72.0): the children's bookshelf, library, book pile, tags, plank and discs, drawn for the
 * mock-ups and meant to be replaced by the final art. They're baked into src/ui/standins, one folder on its own;
 * its README says how to swap them. Drawn as plain SVG with one filter, the mock-ups' own, not paper.mjs's.
 */
import { PICTURES as BALLOON } from './balloon.mjs';
import { raw } from './parts.mjs';
import { PICTURES as REDWOOD } from './redwood.mjs';

const PAPER =
  '<filter id="p" x="-20%" y="-20%" width="140%" height="150%" color-interpolation-filters="sRGB">' +
  '<feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" seed="4" result="n"/>' +
  '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .2 -.04" result="g"/>' +
  '<feComposite in="g" in2="SourceAlpha" operator="in" result="gg"/>' +
  '<feMerge result="body"><feMergeNode in="SourceGraphic"/><feMergeNode in="gg"/></feMerge>' +
  '<feOffset in="SourceAlpha" dx="1.1" dy="1.1" result="o1"/><feComposite in="SourceAlpha" in2="o1" operator="out" result="e1"/><feFlood flood-color="#fff" flood-opacity=".5"/><feComposite in2="e1" operator="in" result="hi"/>' +
  '<feOffset in="SourceAlpha" dx="-1.1" dy="-1.1" result="o2"/><feComposite in="SourceAlpha" in2="o2" operator="out" result="e2"/><feFlood flood-color="#000" flood-opacity=".22"/><feComposite in2="e2" operator="in" result="lo"/>' +
  '<feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b"/><feOffset in="b" dx="1.5" dy="3" result="bo"/><feFlood flood-color="#1b2030" flood-opacity=".42"/><feComposite in2="bo" operator="in" result="sh"/>' +
  '<feMerge><feMergeNode in="sh"/><feMergeNode in="body"/><feMergeNode in="hi"/><feMergeNode in="lo"/></feMerge></filter>';

/** One picture, three pixels to a CSS px: they're small, and the bookshelf stands at 1.5 times its size on a tablet. */
const picture = (width, height, body) => ({ width, height, pixels: 3, draw: () => [raw(body, PAPER)] });

const rect = (x, y, w, h, r, fill, turn = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" filter="url(#p)"${turn && ` transform="rotate(${turn})"`}/>`;
const band = (x, y, w, h, opacity) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff6df" opacity="${opacity}"/>`;
const CREAM = '#fff6df';

/** The books on one shelf: [x, y, width, height, colour, leaning, a band]. */
const standing = (books) => books.map(([x, y, w, h, fill, lean, banded]) => rect(x, y, w, h, 1.5, fill, lean ? `9 ${x} ${y + h}` : '') + (banded ? band(x + 2, y + 7, w - 4, 3, 0.85) : '')).join('');
const shelf =
  rect(12, 16, 136, 140, 5, '#a5653a') +
  rect(20, 24, 120, 124, 2, '#6b3d22') +
  standing([
    [24, 34, 11, 47, '#e0523f'],
    [36.5, 41, 14, 40, '#d9658b', false, true],
    [52, 37, 9, 44, '#e8793f'],
    [62.5, 45, 13, 36, '#3f77b5'],
    [77, 39, 10, 42, '#6fa84f', false, true],
    [88.5, 35, 12, 46, '#2f8f86', true],
    [108.5, 43, 9, 38, '#7a5aa6'],
    [119, 38, 14, 43, '#f2b84b', false, true],
  ]) +
  rect(17, 82, 126, 8, 2, '#c07c49') +
  standing([
    [24, 107, 13, 34, '#3f77b5'],
    [38.5, 101, 10, 40, '#6fa84f', false, true],
    [50, 97, 14, 44, '#2f8f86', true],
    [72, 105, 9, 36, '#7a5aa6'],
    [82.5, 100, 12, 41, '#f2b84b', false, true],
    [96, 96, 10, 45, '#f6e3bd'],
    [107.5, 103, 13, 38, '#e0523f'],
  ]) +
  rect(17, 141, 126, 9, 2, '#c07c49') +
  rect(6, 8, 148, 12, 4, '#c98a52');

const library =
  rect(18, 62, 134, 92, 3, '#f3e6cc') +
  '<path d="M85 12 160 62H10z" fill="#c65342" filter="url(#p)"/><path d="M85 26 128 55H42z" fill="#dd6f57" filter="url(#p)"/>' +
  `<circle cx="85" cy="44" r="10" fill="${CREAM}" filter="url(#p)"/><path d="M85 38.5v5.5l4 2.6" stroke="#4a2a18" stroke-width="2" fill="none" stroke-linecap="round"/>` +
  rect(12, 58, 146, 10, 3, CREAM) +
  [26, 52, 106, 132].map((x) => rect(x, 68, 12, 76, 3, '#fffaf0')).join('') +
  '<path d="M70 146V96a15 15 0 0 1 30 0v50z" fill="#2f7f78" filter="url(#p)"/><circle cx="94" cy="118" r="2.2" fill="#f6d27a"/><path d="M85 84v62" stroke="#1d5c57" stroke-width="1.5"/>' +
  rect(40.5, 86, 9, 20, 2, '#8cc6dc') +
  rect(120.5, 86, 9, 20, 2, '#8cc6dc') +
  rect(10, 142, 150, 9, 2, '#e2cfa8') +
  rect(2, 150, 166, 10, 3, '#d1b98b');

/** The pile, from the ground up: [x, y, width, height, colour]. */
const stack = [
  [16, 118, 118, 20, '#3f77b5'],
  [28, 101.5, 104, 16, '#e0523f'],
  [15, 79, 112, 22, '#f2b84b'],
  [35, 63.5, 92, 15, '#6fa84f'],
  [23, 44, 100, 19, '#d9658b'],
  [38, 27.5, 80, 16, '#2f8f86'],
]
  .map(([x, y, w, h, fill]) => rect(x, y, w, h, 3, fill) + `<rect x="${x + w - 9}" y="${y + 3}" width="7" height="${h - 6}" fill="#f6eedd"/>` + band(x + 9, y, 6, h, 0.8))
  .join('');

/** A tag, a little bowed as cut paper is, 8 px in from the picture's sides, 7 from its top and 11 from its foot. */
const tag = (width, height, fill = CREAM) => {
  const w = width - 16;
  const h = (height - 18) / 2;
  return picture(width, height, `<path d="M8 7q${w / 2} -3 ${w} 0l-2 ${h}l2 ${h}q-${w / 2} 3 -${w} 0l2 -${h}z" fill="${fill}" filter="url(#p)"/>`);
};
const disc = (size, x, y, r, fill) => picture(size, size, `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" filter="url(#p)"/>`);

/**
 * The opening screen's bookcase (screens/launchShelf.css): see-through grain laid over the plain colours of its wood
 * and books, so one small picture suits every colour, by day and night. Paper is a tile; wood is stretched along a board.
 */
const specks = (id, seed, frequency, colour, channel, gain, floor) =>
  `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="3" seed="${seed}" result="n${id}"/>` +
  `<feColorMatrix in="n${id}" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${channel === 'r' ? gain : 0} 0 0 ${channel === 'r' ? 0 : gain} ${floor}" result="a${id}"/>` +
  `<feFlood flood-color="${colour}"/><feComposite in2="a${id}" operator="in" result="${id}"/>`;
const grain = (width, height, margin, layers) =>
  [raw(`<rect x="${-margin}" y="${-margin}" width="${width + margin * 2}" height="${height + margin * 2}" filter="url(#g)"/>`, `<filter id="g" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">${layers}<feMerge><feMergeNode in="dark"/><feMergeNode in="light"/></feMerge></filter>`)];

export const PICTURES = {
  'standin-shelf': picture(160, 170, shelf),
  'standin-library': picture(170, 170, library),
  'standin-stack': picture(150, 150, stack),
  'standin-tag': tag(166, 56),
  'standin-tag-large': tag(222, 78),
  'standin-tag-greeting': tag(230, 80),
  'standin-tag-wide': tag(346, 58),
  'standin-tag-filter': tag(100, 58),
  'standin-tag-chosen': tag(100, 58, '#2f6f8f'),
  'standin-tag-scan': tag(374, 104, '#2f6f8f'),
  'standin-tile': tag(166, 166),
  // The children's sky, behind the opening screen too: its own copies, as the journeys' pictures are never precached.
  'standin-sun': REDWOOD.sun,
  'standin-clouds': BALLOON['clouds-low'],
  'standin-paper': { width: 64, height: 64, pixels: 2, tile: 'xy', draw: () => grain(64, 64, 64, specks('dark', 4, '.9', '#2a1608', 'a', 0.5, -0.17) + specks('light', 9, '.8', '#fff', 'r', 0.5, -0.17)) },
  'standin-wood': { width: 240, height: 24, pixels: 2, draw: () => grain(240, 24, 0, specks('dark', 7, '.012 .32', '#3a1c08', 'a', 1.5, -0.62) + specks('light', 3, '.02 .4', '#ffe9c4', 'r', 1.1, -0.5)) },
  'standin-plank': picture(382, 34, rect(8, 6, 366, 14, 3, '#c98a52') + rect(8, 18, 366, 6, 2, '#a5653a')),
  'standin-plank-wide': picture(1000, 34, rect(8, 6, 984, 14, 3, '#c98a52') + rect(8, 18, 984, 6, 2, '#a5653a')),
  'standin-disc': disc(64, 31, 30, 26, CREAM),
  'standin-disc-due': disc(40, 19, 18, 15, '#d8433b'),
};
