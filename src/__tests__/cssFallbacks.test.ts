import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// 1.21.1: the PRODUCTION CSS keeps a fallback before every newer viewport unit, and writes media
// queries old browsers understand. Vite's default CSS target treated dvh/lvh/svh as safe and the
// minifier dropped the `100vh` line before each one (Chrome 103 got no height at all: the journey
// scene was 0 px tall), and it rewrote min-width/max-width queries into range syntax
// (`width>=48rem`), which Chrome only reads from 104. The fix is build.cssTarget in vite.config.ts
// (Chrome / Edge 103, Safari 15; the app's real Safari minimum is 15.4, for <dialog> showModal(),
// structuredClone and Object.hasOwn: see CLAUDE.md "Build"). This runs the real production build
// (vite build, with that config) into a temp folder and reads every CSS file it writes.

/** Units newer than our oldest browsers: each needs a fallback first, or an @supports guard. */
const NEW_UNIT = /\d(?:dvh|lvh|svh|dvw|lvw|svw|dvb|lvb|svb|dvi|lvi|svi|dvmin|lvmin|svmin|dvmax|lvmax|svmax)\b/;

interface Declaration {
  /** The rule's selector, with any @media / @supports around it. */
  where: string;
  property: string;
  value: string;
  /** The declarations before it in the same rule. */
  before: { property: string; value: string }[];
  /** The @supports conditions around it. */
  supports: string[];
}

/** Every declaration in a (minified) stylesheet, with its rule and the at-rules around it. */
function declarations(css: string): Declaration[] {
  const out: Declaration[] = [];
  const stack: string[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const close = css.indexOf('}', i);
    if (close === -1) break;
    if (open !== -1 && open < close) {
      const prelude = css.slice(i, open).trim();
      const next = css.indexOf('{', open + 1);
      const end = css.indexOf('}', open + 1);
      if (prelude.startsWith('@') || (next !== -1 && next < end)) {
        // An at-rule (or anything holding nested blocks): go inside.
        stack.push(prelude);
        i = open + 1;
        continue;
      }
      const body = css.slice(open + 1, end);
      const before: { property: string; value: string }[] = [];
      for (const part of body.split(';')) {
        const colon = part.indexOf(':');
        if (colon < 1) continue;
        const property = part.slice(0, colon).trim();
        const value = part.slice(colon + 1).trim();
        out.push({ where: [...stack, prelude].join(' > '), property, value, before: [...before], supports: stack.filter((s) => s.startsWith('@supports')) });
        before.push({ property, value });
      }
      i = end + 1;
      continue;
    }
    stack.pop();
    i = close + 1;
  }
  return out;
}

let outDir = '';
let files: { name: string; css: string }[] = [];

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'lc-cssbuild-'));
  // The Vite command line in its own process: building inside the test runner's module loader is far slower.
  const vite = join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const run = spawnSync(process.execPath, [vite, 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`vite build failed: ${run.stderr || run.stdout}`);
  const assets = join(outDir, 'assets');
  files = readdirSync(assets)
    .filter((name) => name.endsWith('.css'))
    .map((name) => ({ name, css: readFileSync(join(assets, name), 'utf8') }));
}, 180_000);

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe('the production CSS keeps its viewport-unit fallbacks (Chrome 103, Safari 15)', () => {
  it('every dvh/lvh/svh-style declaration has a vh, % or fixed fallback before it in the same rule, or an @supports guard', () => {
    const checked: string[] = [];
    for (const { name, css } of files) {
      for (const d of declarations(css)) {
        if (!NEW_UNIT.test(d.value)) continue;
        checked.push(`${name.replace(/-[\w-]{8}\.css$/, '')}: ${d.where} { ${d.property}: ${d.value} }`);
        const guarded = d.supports.some((s) => NEW_UNIT.test(s));
        const fallback = d.before.some((b) => b.property === d.property && !NEW_UNIT.test(b.value));
        expect(guarded || fallback, `no fallback before ${d.where} { ${d.property}: ${d.value} } in ${name}`).toBe(true);
      }
    }
    // The rules this release fixed (and the scanner's guarded ones) are all among those checked.
    const joined = checked.join('\n');
    for (const rule of ['.journey-scene { height: 100lvh }', '.stack-dev { height: 100dvh }', '.stack-dev__panel { max-height: 50dvh }', 'body { min-height: 100dvh }', '--scanner-max-height: 55svh', '--scanner-max-height: 50svh']) {
      expect(joined, rule).toContain(rule);
    }
  });

  it('the journey scene’s fallback is a full-view height, so Chrome 103 still sees the scene', () => {
    const scene = files.flatMap(({ css }) => declarations(css)).find((d) => d.where === '.journey-scene' && d.value === '100lvh');
    expect(scene?.before).toContainEqual({ property: 'height', value: '100vh' });
  });

  it('media queries use min-/max- features, not range syntax (Chrome reads `width>=…` only from 104)', () => {
    for (const { name, css } of files) {
      const queries = css.match(/@media[^{]*/g) ?? [];
      for (const query of queries) expect(query, `${name}: ${query}`).not.toMatch(/\((?:width|height|aspect-ratio)\s*[<>]=?/);
    }
    expect(files.some(({ css }) => css.includes('@media (min-width:48rem)'))).toBe(true);
  });

  it('keeps the shared landscape bands, the books header, the hub and the journey screen in min-/max- form (docs/layout.md)', () => {
    const all = files.map(({ css }) => css).join('\n');
    // Both bands survive minifying as orientation + max-height (src/ui/layoutBands.ts).
    expect(all).toContain('@media (orientation:landscape) and (max-height:50rem)');
    expect(all).toContain('@media (orientation:landscape) and (max-height:30rem)');
    const rules = files.flatMap(({ css }) => declarations(css));
    // The landscape width (80rem): My Bookshelf / Library Books take it in the band; two header rows from 40rem wide.
    expect(rules).toContainEqual(expect.objectContaining({ where: ':root', property: '--content-max-landscape', value: '80rem' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: '@media (orientation:landscape) and (max-height:50rem) > :root', property: '--content-max-books', value: 'var(--content-max-landscape)' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: '@media (min-width:40rem) > .books-bar', property: 'position', value: 'sticky' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: '@media (min-width:40rem) > .books-tools', property: 'display', value: 'flex' }));
    // The hub (1.37.0): four tiles in a row between two rows in the band, the tiles' height by band.
    const band = '@media (orientation:landscape) and (max-height:50rem)';
    expect(rules).toContainEqual(expect.objectContaining({ where: `${band} > .hub .tile-grid`, property: 'grid-template-columns', value: 'repeat(4,minmax(0,1fr))' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: `${band} > .hub__top,.hub__footer`, property: 'display', value: 'flex' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: `${band} > :root`, property: '--hub-tile-height', value: '13rem' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: '@media (orientation:landscape) and (max-height:30rem) > :root', property: '--hub-tile-height', value: '8.5rem' }));
    // The journey screen (1.38.0): Back fixed in the corner everywhere; the side column in the band.
    expect(rules).toContainEqual(expect.objectContaining({ where: '.back-fab', property: 'position', value: 'fixed' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: `${band} > .page.journey-page`, property: 'display', value: 'grid' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: `${band} > .journey-page>.journey-page__side`, property: 'position', value: 'sticky' }));
    // The book focus view (1.39.0): the cover beside the details in the band, upright otherwise.
    expect(rules).toContainEqual(expect.objectContaining({ where: '.book-focus__card', property: 'flex-direction', value: 'column' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: `${band} > .book-focus__card`, property: 'flex-direction', value: 'row' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: '@media (orientation:landscape) and (max-height:30rem) > .book-focus__title', property: 'font-size', value: 'var(--text-lg)' }));
    expect(rules).toContainEqual(expect.objectContaining({ where: '@media (orientation:landscape) and (max-height:30rem) > :root', property: '--focus-info-width', value: '16rem' }));
  });

  it('the cover shelf: planks in both themes, three across upright, a cover height in each band, no content-visibility (1.40.0)', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    const at = (where: string, property: string) => rules.filter((d) => d.where === where && d.property === property).map((d) => d.value);
    const dark = '@media (prefers-color-scheme:dark) > :root';
    // The plank's colours in light and dark, its height and the covers' sizes as tokens.
    for (const token of ['--shelf-board-top', '--shelf-board-bottom', '--shelf-board-highlight', '--shelf-board-shadow', '--shelf-cover-shadow', '--shelf-set-edge-1', '--shelf-set-edge-2']) {
      expect(at(':root', token), token).toHaveLength(1);
      expect(at(dark, token), token).toHaveLength(1);
      expect(at(dark, token), token).not.toEqual(at(':root', token));
    }
    expect(at(':root', '--shelf-board-height')).toEqual(['.75rem']);
    expect(at(':root', '--shelf-columns')).toEqual(['3']);
    expect(at(':root', '--shelf-cover-height')).toEqual(['12.375rem']);
    expect(at('@media (orientation:landscape) and (max-height:30rem) > :root', '--shelf-cover-height')).toHaveLength(1);
    // The plank: a gradient between the two tokens, under each row.
    expect(at('.cover-shelf__row:before', 'background')).toEqual(['linear-gradient(var(--shelf-board-top), var(--shelf-board-bottom))']);
    expect(at('.cover-shelf__row:before', 'height')).toEqual(['var(--shelf-board-height)']);
    // Upright the probe cell is a share of the row; in the band it takes the band's cover height.
    expect(at('.cover-shelf__probe-cell', 'aspect-ratio')).toEqual(['var(--cover-aspect)']);
    expect(at('@media (orientation:landscape) and (max-height:50rem) > .cover-shelf__probe-cell', 'height')).toEqual(['var(--shelf-cover-height)']);
    // The picture fades in, except for reduced motion.
    expect(at('.shelf-cover__img', 'transition')).toEqual(['opacity var(--duration-crossfade) ease-out']);
    const still = rules.filter((d) => d.where.startsWith('@media (prefers-reduced-motion:reduce) > ') && d.where.includes('.shelf-cover__img'));
    expect(still.map((d) => d.property)).toEqual(expect.arrayContaining(['transition']));
    // Rows near the screen are windowed in JS: content-visibility made scrolling worse, and Safari 15.4 lacks it.
    for (const { name, css } of files) expect(css, name).not.toContain('content-visibility');
  });

  it('the spine shelf prototype: tokens in both themes, the Bookstack’s colours, no scroll snap, the plank, no vh (#/dev/shelf)', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    const at = (where: string, property: string) => rules.filter((d) => d.where === where && d.property === property).map((d) => d.value);
    const dark = '@media (prefers-color-scheme:dark) > :root';
    for (const token of ['--spine-shadow', '--spine-raised-shadow', '--spine-set-frame-colour']) {
      expect(at(':root', token), token).toHaveLength(1);
      expect(at(dark, token), token).toHaveLength(1);
      expect(at(dark, token), token).not.toEqual(at(':root', token));
    }
    // The Bookstack's colours: its ink and shade on every spine, the same in both themes (the fill is spineFill.ts's).
    expect(at('.spine__book', 'color')).toEqual(['var(--color-on-book)']);
    expect(at('.spine__book', 'background-image')).toEqual(['linear-gradient(to right, transparent 55%, var(--color-book-shade))']);
    for (const token of ['--color-on-book', '--color-book-shade', '--book-spine-saturation', '--book-spine-lightness']) expect(at(dark, token), token).toEqual([]);
    for (const token of ['--spine-width', '--spine-height', '--spine-raise', '--spine-grow', '--spine-select-gap', '--spine-side-width']) expect(at(':root', token), token).toHaveLength(1);
    expect(at('@media (orientation:landscape) and (max-height:50rem) > :root', '--spine-height')).toHaveLength(1);
    // No scroll snap (1.43.0): the row glides onto the nearest spine itself, and a mandatory snap put every position it set back on a spine.
    expect(rules.filter((d) => d.where.includes('.spine') && d.property.startsWith('scroll-snap'))).toEqual([]);
    // The raise and gap are transforms SpineRow writes a frame at a time; they ease only with the rise on the selected spine alone, and never for reduced motion.
    // The 3D book's follow box (1.45.0) copies them and eases with them (there is no 3D book with reduced motion).
    // The two-tier shelf's rows glide between tiers; with reduced motion TwoTierShelf crossfades them instead (--fading).
    expect(rules.filter((d) => /(^| > )\.spine/.test(d.where) && d.property === 'transition').map((d) => `${d.where} ${d.value}`)).toEqual([
      '.spine-tier--gliding transform var(--duration-tier-glide) var(--ease-glide)',
      '.spine-tier--fading opacity var(--duration-crossfade) linear',
      '.spine-row__scroller--ease .spine__book transform var(--duration-spine-settle) var(--ease-glide)',
      '@media (prefers-reduced-motion:reduce) > .spine-row__scroller--ease .spine__book none',
      '.spine-row__scroller--ease~.spine-row__layer .book3d-follow transform var(--duration-spine-settle) var(--ease-glide)',
    ]);
    // The cover shelf's plank under the row, and the title along the spine on one line.
    expect(at('.spine-row:after', 'background')).toEqual(['linear-gradient(var(--shelf-board-top), var(--shelf-board-bottom))']);
    expect(at('.spine-row:after', 'height')).toEqual(['var(--shelf-board-height)']);
    expect(at('.spine__title', 'writing-mode')).toEqual(['vertical-rl']);
    expect(at('.spine__title', 'white-space')).toEqual(['nowrap']);
    expect(at('.spine__title', 'text-overflow')).toEqual(['ellipsis']);
    // The page is fixed to the view's edges: no viewport units at all.
    expect(rules.filter((d) => /^\.spine/.test(d.where) && /\d(?:[dls]?v[hw]|vmin|vmax)\b/.test(d.value))).toEqual([]);
    // The panel's sharper cover is one of the shelf cover's pictures: it fades in, and not for reduced motion.
    const still = rules.filter((d) => d.where.startsWith('@media (prefers-reduced-motion:reduce) > ') && d.where.includes('.shelf-cover__img'));
    expect(still.map((d) => d.property)).toEqual(expect.arrayContaining(['transition']));
  });

  it('List rows put their buttons under the title when the title would get narrower than --list-info-min, at any width (1.41.1)', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    const at = (where: string, property: string) => rules.filter((d) => d.where === where && d.property === property).map((d) => d.value);
    // 1.41.0 and before: one grid line (cover | title | buttons) stacked only under 26rem, so on a
    // 430 px phone a loan's read button, Renewed and Returned left the title a few pixels. Now the
    // row wraps by the room it has, not by a viewport breakpoint.
    expect(at('.book-row', 'display')).toEqual(['flex']);
    expect(at('.book-row', 'flex-wrap')).toEqual(['wrap']);
    expect(rules.filter((d) => d.where.startsWith('@media') && /width/.test(d.where) && d.where.includes('.book-row'))).toEqual([]);
    expect(at(':root', '--list-info-min')).toEqual(['9rem']);
    // The title keeps --list-info-min (or what is left beside the cover) and takes the spare room.
    const info = at('.book-row__info', 'flex');
    expect(info).toHaveLength(1);
    expect(info[0]).toMatch(/^10000 1 min\(var\(--list-info-min\), calc\(100% - var\(--list-cover-height\) - var\(--space-3\)\)\)$/);
    expect(at('.book-row__info', 'min-width')).toEqual(['0']);
    // The buttons fill a line of their own; Renewed and Returned wrap together.
    expect(at('.book-row__read', 'flex')).toEqual(['auto']);
    expect(at('.book-row__read', 'flex-wrap')).toEqual(['wrap']);
    expect(at('.book-row__icons', 'flex')).toEqual(['none']);
    // A fixed basis and minimum (a percentage sized the buttons' box one way and laid them out another).
    expect(at('.book-row__read .read-toggle', 'flex')).toEqual(['1 1 var(--list-read-min)']);
    expect(at('.book-row__read .read-toggle', 'min-width')).toEqual(['var(--list-read-min)']);
    expect(at('.book-row__read .read-toggle', 'width')).toEqual(['auto']);
    // Titles wrap at words, chips as whole chips.
    expect(at('.book-row__title', 'overflow-wrap')).toEqual(['break-word']);
    expect(at('.book-row__state .due-chip', 'white-space')).toEqual(['nowrap']);
  });

  it('the book focus view: shown only while open, rises with a from-only keyframe, still for reduced motion', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    // Only an open dialog is laid out: a display on .book-focus itself would show it closed.
    expect(rules).toContainEqual(expect.objectContaining({ where: '.book-focus[open]', property: 'display', value: 'flex' }));
    expect(rules.filter((d) => d.where === '.book-focus' && d.property === 'display')).toEqual([]);
    // From below the screen; the resting style is the finished state (so animation:none shows it).
    const rise = rules.filter((d) => d.where.startsWith('@keyframes book-focus-rise'));
    expect(rise.map((d) => d.where)).toEqual(['@keyframes book-focus-rise > 0%']);
    expect(rise[0].value).toMatch(/^translateY\(calc\(50vh \+ 50%\)\)$/);
    const still = rules.filter((d) => d.where.startsWith('@media (prefers-reduced-motion:reduce) > ') && d.where.includes('.book-focus__card'));
    expect(still.map((d) => `${d.property}:${d.value}`)).toEqual(expect.arrayContaining(['animation:none', 'transition:none']));
    expect(rules).toContainEqual(expect.objectContaining({ where: '.book-focus::backdrop', property: 'background', value: 'var(--color-backdrop)' }));
  });
});

// 1.27.0: no CSS our oldest browsers (Chrome / Edge 103, Safari 15.4) misread. `:modal` in a
// selector (in JS) once blanked every celebration on Chrome 103 (1.26.0). Individual transform
// properties (`translate:` and friends, Chrome 104), `@container` and `:has()` (Chrome 105),
// `@property` (Safari 16.4), `color-mix()` (Chrome 111) and `animation-composition` (Chrome 112)
// are all newer. The two older uses are allowed by name: the Family Staircase's
// `:root:has(.family-stack)` only stops the page's overscroll where it's understood, and a
// `color-mix()` background has a plain one before it.
describe('the production CSS uses nothing newer than Chrome 103 and Safari 15.4', () => {
  const ALLOWED_HAS = /^:root:has\(\.family-stack\)(?: body)?$/;

  it('no :modal, @container, @property, animation-composition or individual transform properties', () => {
    for (const { name, css } of files) {
      expect(css, name).not.toContain(':modal');
      expect(css, name).not.toContain('@container');
      expect(css, name).not.toContain('@property');
      expect(css, name).not.toContain('animation-composition');
      for (const d of declarations(css)) expect(d.property, `${name}: ${d.where}`).not.toMatch(/^(?:translate|rotate|scale)$/);
    }
  });

  it(':has() only in the Family Staircase’s overscroll rule', () => {
    for (const { name, css } of files) {
      for (const d of declarations(css)) {
        if (!d.where.includes(':has(')) continue;
        const selectors = (d.where.split(' > ').pop() ?? '').split(',').map((s) => s.trim());
        for (const selector of selectors) expect(selector, `${name}: ${d.where}`).toMatch(ALLOWED_HAS);
      }
    }
  });

  it('every color-mix() has a plain value for the same property before it', () => {
    let seen = 0;
    for (const { name, css } of files) {
      for (const d of declarations(css)) {
        if (!d.value.includes('color-mix(')) continue;
        seen += 1;
        expect(
          d.before.some((b) => b.property === d.property && !b.value.includes('color-mix(')),
          `no fallback before ${d.where} { ${d.property}: ${d.value} } in ${name}`,
        ).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('the sheets’ dim backdrop is declared on ::backdrop itself, in both themes (it inherits nothing from :root on Chrome 103 / Safari 15.4)', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    const backdrop = rules.filter((d) => d.property === '--color-backdrop');
    expect(backdrop.map((d) => d.where).sort()).toEqual(['::backdrop', '@media (prefers-color-scheme:dark) > ::backdrop']);
    for (const d of backdrop) expect(d.value, d.where).toMatch(/^(?:rgba?\(|#)/);
    expect(rules).toContainEqual(expect.objectContaining({ where: '.sheet::backdrop', property: 'background', value: 'var(--color-backdrop)' }));
  });

  it('every token the focus view’s ::backdrop uses is declared on ::backdrop itself, as on :root (the 3D book fades its dim)', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    const onBackdrop = new Map(rules.filter((d) => d.where === '::backdrop').map((d) => [d.property, d.value]));
    const onRoot = new Map(rules.filter((d) => d.where === ':root').map((d) => [d.property, d.value]));
    // (The crop screen's backdrop uses --color-scanner-bg, unset there; its dialog paints the same black over it.)
    const used = rules.filter((d) => d.where.endsWith('::backdrop') && d.where.includes('book-focus') && !d.property.startsWith('--')).flatMap((d) => [...d.value.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    expect(used).toEqual(expect.arrayContaining(['--color-backdrop', '--duration-spine-expand', '--ease-glide']));
    for (const name of new Set(used)) {
      expect(onBackdrop.has(name), name).toBe(true);
      if (onRoot.has(name)) expect(onBackdrop.get(name), name).toBe(onRoot.get(name));
    }
  });

  it('focus the app moved after a tap shows no ring, above every component ring (quietFocus.ts, 1.39.1)', () => {
    const rules = files.flatMap(({ css }) => declarations(css));
    const rule = (where: string) => rules.filter((d) => d.where === where).map((d) => `${d.property}:${d.value}`);
    expect(rule(':root [data-quiet-focus]:focus-visible')).toEqual(['outline:none']);
    expect(rule('.canvas-stack>.canvas-stack__scroller[data-quiet-focus]:focus-visible+.canvas-stack__canvas')).toEqual(['outline:none']);
    // Keyboard focus still draws the ring.
    expect(rules).toContainEqual(expect.objectContaining({ property: 'outline', value: 'var(--border-thick) solid var(--color-focus)' }));
    // A quiet focus only hides the ring (and a tapped menu's first-item highlight).
    const quiet = rules.filter((d) => d.where.includes('data-quiet-focus'));
    expect(quiet.map((d) => d.property).sort()).toEqual(['background', 'outline', 'outline']);
  });

  it('the finale scene fills its dialog (100%), not the large viewport', () => {
    const scene = files.flatMap(({ css }) => declarations(css)).filter((d) => d.where === '.journey-finale .journey-scene');
    expect(scene.map((d) => `${d.property}:${d.value}`)).toEqual(expect.arrayContaining(['position:absolute', 'height:100%']));
  });
});

// 1.23.0: the shared print rules (src/ui/print/print.css) and the poster sheet come through the
// production build intact, scoped to a print job, with no global page rule (printJob.ts adds the A4
// page rule only while a job prints).
describe('the production CSS keeps the print rules, scoped to a print job', () => {
  const all = () => files.flatMap(({ name, css }) => declarations(css).map((d) => ({ ...d, name })));

  it('only the print root prints, and only while a job is on', () => {
    const print = all().filter((d) => d.where.startsWith('@media print > '));
    const rule = (selector: string) => print.filter((d) => d.where === `@media print > ${selector}`).map((d) => `${d.property}:${d.value}`);
    expect(rule('html[data-print-job] #root')).toEqual(['display:none']);
    expect(rule('html[data-print-job] .print-root')).toEqual(expect.arrayContaining(['-webkit-print-color-adjust:exact', 'print-color-adjust:exact', 'display:block']));
    expect(rule('html[data-print-job],html[data-print-job] body')).toEqual(expect.arrayContaining(['margin:0', 'background:var(--print-paper)']));
    // Nothing else in a print block hides the app or shows the root.
    for (const d of print) {
      if (/#root|print-root|html|body/.test(d.where)) expect(d.where, `${d.name}: ${d.where}`).toMatch(/^@media print > html\[data-print-job\]/);
    }
    expect(all().filter((d) => d.where === '.print-root').map((d) => `${d.property}:${d.value}`)).toEqual(['display:none']);
  });

  it('no global page rule in any built stylesheet', () => {
    for (const { name, css } of files) expect(css, name).not.toContain('@page');
  });

  it('a poster is one A4 sheet with both page-break properties, for old browsers too', () => {
    const sheet = all().filter((d) => d.where === '.poster-sheet').map((d) => `${d.property}:${d.value}`);
    expect(sheet).toEqual(expect.arrayContaining(['width:var(--print-page-width)', 'height:var(--print-page-height)', 'break-after:page', 'page-break-after:always']));
    // The posters' CSS is in a lazy chunk (shared by the posters section and, since 1.26.0, the
    // custom journey form), never in the main bundle.
    const posterFiles = files.filter(({ css }) => css.includes('.poster-sheet')).map(({ name }) => name);
    expect(posterFiles).toHaveLength(1);
    expect(posterFiles[0]).toMatch(/^(?:PostersSection|posters-print)-/);
  });
});
