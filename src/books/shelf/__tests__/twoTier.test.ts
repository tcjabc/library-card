import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { strings } from '../../../strings';
import { TwoTierShelf, type TierContent } from '../TwoTierShelf';

// The two-tier spine shelf (prototype, #/dev/shelf): My Bookshelf below, the Library above.
const css = readFileSync('src/books/shelf/spineShelf.css', 'utf8');
const row = readFileSync('src/books/shelf/SpineRow.tsx', 'utf8');
const theme = readFileSync('src/theme.css', 'utf8');
const t = strings.dev;

const tier = (name: string, count: number, body: string): TierContent => ({ name, count, render: () => createElement('p', { className: 'body' }, body) });
const html = renderToStaticMarkup(
  createElement(TwoTierShelf, {
    tiers: {
      mine: tier(t.spineTierMine, 155, 'the Mine shelf'),
      library: tier(t.spineTierLibrary, 0, t.spineTierEmptyLibrary),
    },
  }),
);

describe('the two-tier shelf', () => {
  it('starts on Mine: its tier shows, the Library\'s is hidden (still there, keeping its place)', () => {
    const panels = [...html.matchAll(/<div id="([^"]+)" class="spine-tier" role="tabpanel" aria-labelledby="([^"]+)"( aria-hidden="true")?( style="([^"]*)")?>/g)];
    expect(panels.map((p) => p[1].endsWith('-library'))).toEqual([true, false]);
    expect(panels[0][3]).toBeTruthy();
    expect(panels[0][5]).toContain('visibility:hidden');
    expect(panels[1][3]).toBeUndefined();
    expect(html).toContain('the Mine shelf');
    expect(html).toContain(t.spineTierEmptyLibrary);
  });

  it('has handles that are a tablist: Library ▲ above, Mine ▼ below, with counts, Mine selected', () => {
    expect(html).toMatch(/role="tablist" aria-label="Which shelf" aria-orientation="vertical"/);
    const tabs = [...html.matchAll(/<button id="([^"]+)" type="button" role="tab" class="[^"]+" aria-selected="(true|false)" aria-controls="([^"]+)" aria-label="([^"]+)" tabindex="(-?\d)"/g)];
    expect(tabs.map((m) => [m[2], m[4], m[5]])).toEqual([
      ['false', 'Library, 0 books', '-1'],
      ['true', 'Mine, 155 books', '0'],
    ]);
    for (const m of tabs) expect(html).toContain(`id="${m[3]}"`);
    expect(html).toContain('Library ▲');
    expect(html).toContain('Mine ▼');
    expect(html).toMatch(/<p class="visually-hidden" aria-live="polite">/);
  });

  it('leaves vertical swipes to the tiers and Up / Down to the tier switch', () => {
    // The row (the touch's nearest scroll container) and the view scroll only sideways.
    expect(css).toMatch(/\.spine-tiers__view \{[^}]*touch-action: pan-x;/);
    expect(css).toMatch(/\.spine-tiers \.spine-row__scroller \{\n {2}touch-action: pan-x;/);
    // The row hands Up and Down over before they step through the spines.
    expect(row.indexOf("onUpDown && (event.key === 'ArrowUp' || event.key === 'ArrowDown')")).toBeLessThan(row.indexOf('const next = stepIndex('));
    expect(theme).toContain('--duration-tier-glide: 420ms;');
    expect(theme).toContain('--spine-tier-rail: ');
  });
});
