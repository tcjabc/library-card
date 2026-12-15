import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEPTH_ASPECT } from '../book3d';

// The angled spine shelf's room (1.47.0): the plank, its front edge and the wall, still planes in
// the row's 3D space beside the scroller, kept off the scroller's plane and the 3D book's space.
const css = readFileSync('src/books/shelf/spineShelf.css', 'utf8');
const theme = readFileSync('src/theme.css', 'utf8');
const row = readFileSync('src/books/shelf/SpineRow.tsx', 'utf8');
const shelf = readFileSync('src/books/shelf/SpineShelf.tsx', 'utf8');
const page = readFileSync('src/books/shelf/SpineShelfPage.tsx', 'utf8');
const en = readFileSync('src/strings/en.ts', 'utf8');
const rule = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('\n}', at));
};
const dark = theme.slice(theme.indexOf('@media (prefers-color-scheme: dark)'));

describe('the angled shelf\'s room', () => {
  it('is in the row, aria-hidden, before the scroller (never inside it)', () => {
    const room = row.indexOf('<span className="spine-row__room" aria-hidden="true">');
    expect(room).toBeGreaterThan(0);
    expect(room).toBeLessThan(row.indexOf('className={`spine-row__scroller'));
    for (const plane of ['wall', 'plank', 'edge']) expect(row).toContain(`<span className="spine-room__${plane}" />`);
  });

  it('stays under the page\'s bar (the wall reaches up behind it)', () => {
    expect(rule('.spine-page__bar')).toMatch(/position: relative;\n {2}z-index: var\(--z-sticky\);/);
  });

  it('shows only on the angled shelf (none with reduced motion or the panel look), turned with the row', () => {
    expect(rule('.spine-row__room')).toMatch(/display: none/);
    expect(rule('.spine-shelf--angled .spine-row__room')).toMatch(/display: block/);
    expect(css).toMatch(/\.spine-shelf--angled \.spine-row__scroller,\n\.spine-shelf--angled \.spine-row__room,\n\.spine-shelf--angled \.spine-row__layer \{\n {2}transform: rotateY\(var\(--spine-shelf-angle\)\);/);
  });

  it('keeps every plane off the scroller and the books: the plank 1px under the feet, the wall 1px behind the deepest book', () => {
    // The scroller ends at the spines' feet; the plank's top lies 1px under them.
    expect(rule('.spine-shelf--angled .spine-row__scroller')).toMatch(/bottom: var\(--shelf-board-height\);\n {2}padding-bottom: 0;/);
    expect(rule('.spine-room__plank')).toMatch(/bottom: calc\(var\(--shelf-board-height\) - 1px\);/);
    expect(rule('.spine-room__wall')).toMatch(/transform: translateZ\(calc\(-1 \* var\(--spine-room-depth\) - 1px\)\);/);
    // The wall is as deep as the deepest book book3d.ts draws.
    expect(theme).toContain(`--spine-wall-depth: ${DEPTH_ASPECT[1]};`);
    expect(rule('.spine-shelf--angled .spine-row__room')).toContain('--spine-room-depth: calc(var(--spine-room-book) * var(--spine-wall-depth));');
  });

  it('follows the Chrome 103 / Safari 15.4 rules', () => {
    const count = (re: RegExp) => (css.match(re) ?? []).length;
    expect(count(/-webkit-mask-image:/g)).toBe(count(/(?<!-webkit-)mask-image:/g));
    expect(count(/-webkit-transform-style: preserve-3d/g)).toBe(count(/(?<!-webkit-)transform-style: preserve-3d/g));
    expect(css).not.toMatch(/^\s*(translate|rotate|scale):/m);
    expect(css).not.toMatch(/color-mix|:has\(/);
  });

  it('drops the far fade with the developer bar\'s Far fade: Off (in the bar and the slim bar\'s Options)', () => {
    expect(rule('.spine-shelf--no-fade .spine-row__scroller')).toMatch(/-webkit-mask-image: none;\n {2}mask-image: none;/);
    expect(css).toMatch(/\.spine-shelf--no-fade \.spine-room__wall,\n\.spine-shelf--no-fade \.spine-room__plank,\n\.spine-shelf--no-fade \.spine-room__edge \{\n {2}--spine-room-far: none;/);
    expect(shelf).toContain("${farFade ? '' : ' spine-shelf--no-fade'}");
    // One switch in the book's choices, which both the bar and the Options menu show.
    const bookChoices = page.slice(page.indexOf('const bookChoices'), page.indexOf('const bar = '));
    expect(bookChoices).toContain('label={t.spineFarFade}');
    expect(page.match(/\{(room && )?bookChoices\}/g)).toEqual(['{bookChoices}', '{room && bookChoices}']);
    expect(page).toContain('farFade: saved?.farFade !== false');
    for (const key of ['spineFarFade', 'spineFarFadeOn', 'spineFarFadeOff']) expect(en, key).toMatch(new RegExp(`\\b${key}: '`));
  });

  it('has its colours in both themes and its sizes as tokens', () => {
    for (const token of ['--spine-wall', '--spine-wall-shade', '--spine-contact-shadow', '--spine-book-shadow']) {
      expect(theme.slice(0, theme.indexOf('@media (prefers-color-scheme: dark)')), token).toContain(`${token}: `);
      expect(dark, token).toContain(`${token}: `);
    }
    for (const token of ['--spine-plank-lip', '--spine-wall-above', '--spine-contact-spread', '--spine-book-shadow-spread', '--spine-page-top', '--spine-far-fade', '--spine-far-edge']) expect(theme, token).toContain(`${token}: `);
    expect(theme).toContain('--spine-shelf-angle: -40deg;');
  });
});
