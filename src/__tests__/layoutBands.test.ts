import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANDSCAPE_BAND, LAYOUT_BANDS, PHONE_LANDSCAPE_BAND } from '../ui/layoutBands';

// The landscape bands are shared (docs/layout.md): every stylesheet writes them out exactly as
// src/ui/layoutBands.ts has them, so a screen's CSS and its script (useMediaQuery) agree on when
// the band applies, and no screen grows a band of its own by accident.

const SRC = join(__dirname, '..');

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

/** Every @media prelude in a stylesheet, whitespace squeezed. */
function mediaQueries(css: string): string[] {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@media\s+([^{]+)\{/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
}

describe('layout bands', () => {
  it('are min/max media queries Chrome 103 reads (no range syntax)', () => {
    for (const band of LAYOUT_BANDS) expect(band).toMatch(/^\(orientation: landscape\) and \(max-height: \d+rem\)$/);
    expect(LANDSCAPE_BAND).not.toBe(PHONE_LANDSCAPE_BAND);
  });

  it('every landscape media query in src is one of the shared bands, written exactly', () => {
    const odd: string[] = [];
    let seen = 0;
    for (const file of cssFiles(SRC)) {
      for (const query of mediaQueries(readFileSync(file, 'utf8'))) {
        if (!query.includes('orientation')) continue;
        seen += 1;
        if (!(LAYOUT_BANDS as readonly string[]).includes(query)) odd.push(`${file.slice(SRC.length + 1)}: ${query}`);
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(odd).toEqual([]);
  });
});
