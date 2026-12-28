import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// 1.76.1: a stylesheet that loads with a later screen stays on the page until the app reloads, so a
// class it shares with another file restyles screens it was never meant for. Opening a journey put
// `.paper-tag { position: absolute }` on every paper label in the app: filters piled up on Home, the
// shelves and the Bookstack until the next reload. So a rule in a late stylesheet may not be made only
// of classes another stylesheet defines, that is, styles on their own (`.paper-tag { … }`): it names one
// of its own too (`.family-stack .books-filter` is fine). And no two stylesheets share an animation's name.

/** Rules allowed to share all their classes, each with why it can't do harm. */
const ALLOWED: Record<string, string> = {
  'screens/journeys/journeyFinale.css: .journey-finale .journey-scene': 'a finish’s own scene; .journey-finale is only ever a finish',
  'screens/journeys/journeyFinale.css: .journey-finale--shown': 'with reduced motion only: no fade',
  'ui/print/print.css: html[data-print-job]': 'only while a job prints (@media print)',
  'ui/print/print.css: html[data-print-job] body': 'only while a job prints (@media print)',
  'ui/print/print.css: html[data-print-job] #root': 'only while a job prints (@media print)',
};

const SRC = join(process.cwd(), 'src');
const name = (file: string) => relative(SRC, file).replace(/\\/g, '/');

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? (entry === '__tests__' ? [] : filesIn(path)) : [path];
  });
}

/** What a module loads with it: `import … from`, `import '…'`, `export … from`, but not `import(…)`. */
function loadedWith(file: string): string[] {
  const code = readFileSync(file, 'utf8');
  const found = [...code.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm)].map((m) => join(dirname(file), m[1]));
  return found.flatMap((path) => [path, `${path}.ts`, `${path}.tsx`, join(path, 'index.ts')].find((p) => existsSync(p) && statSync(p).isFile()) ?? []);
}

/** The stylesheets there from the start: everything main.tsx loads without waiting. */
function fromTheStart(): Set<string> {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (/\.tsx?$/.test(file)) loadedWith(file).forEach(visit);
  };
  visit(join(SRC, 'main.tsx'));
  return new Set([...seen].filter((f) => f.endsWith('.css')).map(name));
}

interface Sheet {
  name: string;
  /** Every selector, one by one. */
  selectors: string[];
  /** The classes it styles on their own: `.x`, `.x:hover`, `.x::before`, but not `.mine .x`. */
  defines: Set<string>;
  animations: string[];
}

const classesOf = (selector: string) => [...selector.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]);

function read(file: string, css: string): Sheet {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const animations = [...text.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  const selectors = [...text.matchAll(/([^{};]+)\{/g)]
    .map((m) => m[1].trim())
    .filter((s) => !s.startsWith('@') && !/^(from|to|[\d.]+%)(\s*,|$)/.test(s))
    .flatMap((s) => s.split(/,(?![^(]*\))/).map((part) => part.trim().replace(/\s+/g, ' ')));
  const defines = new Set(selectors.map(classesOf).filter((classes) => classes.length === 1).flat());
  return { name: file, selectors, defines, animations };
}

/** Rules in the late stylesheets made only of classes other files define, or of no class, as "file: selector (also in …)". */
function clashes(sheets: readonly Sheet[], early: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const sheet of sheets) {
    if (early.has(sheet.name)) continue;
    for (const selector of sheet.selectors) {
      const classes = classesOf(selector);
      const others = (c: string) => sheets.filter((s) => s !== sheet && s.defines.has(c)).map((s) => s.name);
      if (classes.some((c) => others(c).length === 0)) continue;
      const where = [...new Set(classes.flatMap(others))].join(', ');
      out.add(`${sheet.name}: ${selector} (${where ? `also in ${where}` : 'no class at all'})`);
    }
  }
  return [...out];
}

function sharedAnimations(sheets: readonly Sheet[]): string[] {
  const at = new Map<string, Set<string>>();
  for (const s of sheets) for (const a of s.animations) at.set(a, (at.get(a) ?? new Set()).add(s.name));
  return [...at].filter(([, files]) => files.size > 1).map(([a, files]) => `${a}: ${[...files].join(', ')}`);
}

describe('stylesheets that load later', () => {
  const sheets = filesIn(SRC)
    .filter((f) => f.endsWith('.css'))
    .map((f) => read(name(f), readFileSync(f, 'utf8')));
  const early = fromTheStart();

  it('tells what loads at the start from what loads later', () => {
    for (const file of ['theme.css', 'ui/base.css', 'ui/standins/standins.css', 'ui/paperScreen.css', 'screens/hub.css']) expect(early).toContain(file);
    for (const file of ['screens/journeys/paper/paperJourney.css', 'screens/journeys/familyStack.css', 'grownups/grownups.css']) expect(early).not.toContain(file);
  });

  it('never restyle another file’s classes', () => {
    expect(clashes(sheets, early).filter((c) => !(c.split(' (')[0] in ALLOWED))).toEqual([]);
  });

  it('never share an animation’s name', () => {
    expect(sharedAnimations(sheets)).toEqual([]);
  });

  it('would have caught the journey’s label', () => {
    const start = read('ui/standins/standins.css', '.paper-tag { position: relative }');
    const late = read('late.css', '.paper-tag { position: absolute } .mine .paper-tag, .mine { top: 0 } @keyframes in { from { top: 0 } }');
    expect(clashes([start, late], new Set([start.name]))).toEqual(['late.css: .paper-tag (also in ui/standins/standins.css)']);
  });
});
