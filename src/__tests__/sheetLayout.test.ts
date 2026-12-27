import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Sheet } from '../ui/Sheet';
import { LANDSCAPE_BAND } from '../ui/layoutBands';

// 1.46.0: a sheet's main action is never below the fold. The header (title and ✕) and the footer
// (Sheet's `footer`) stay put and only the body scrolls, inside a height that leaves the screen's
// edge showing; Chrome 103 (no dvh, a 100vh taller than the screen) included.

const SRC = join(__dirname, '..');
const base = readFileSync(join(SRC, 'ui/base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first top-level rule with exactly this selector. */
function rule(css: string, selector: string): string {
  const at = css.search(new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{`));
  expect(at, `no "${selector}" rule`).toBeGreaterThanOrEqual(0);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
}

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : tsxFiles(path);
    return name.endsWith('.tsx') ? [path] : [];
  });
}

describe('sheets', () => {
  it('put the header, a scrolling body and the footer in that order (markup)', () => {
    const html = renderToStaticMarkup(
      createElement(Sheet, { title: 'Edit loan', onClose: () => {}, footer: createElement('button', null, 'Save'), children: createElement('p', null, 'Fields') }),
    );
    expect(html).toMatch(/<dialog class="sheet"[^>]*><header class="sheet__header"><h2[^>]*>Edit loan<\/h2><button[^>]*aria-label="Close"[^>]*>✕<\/button><\/header><div class="sheet__body"><p>Fields<\/p><\/div><div class="sheet__footer" data-toast-clear="true"><button>Save<\/button><\/div><\/dialog>/);
    const plain = renderToStaticMarkup(createElement(Sheet, { title: 'Reads', onClose: () => {}, children: 'x' }));
    expect(plain).not.toContain('sheet__footer');
    const wide = renderToStaticMarkup(createElement(Sheet, { title: 'Add a book', onClose: () => {}, columns: true, children: 'x' }));
    expect(wide).toContain('class="sheet sheet--columns"');
  });

  it('scroll only the body, inside a height that keeps clear of the screen’s edge (no vh/dvh)', () => {
    expect(rule(base, '.sheet')).toMatch(/max-height:\s*calc\(100% - var\(--sheet-inset\)\)/);
    expect(rule(base, '.sheet[open]')).toMatch(/display:\s*flex[\s\S]*flex-direction:\s*column[\s\S]*overflow:\s*hidden/);
    const body = rule(base, '.sheet__body');
    expect(body).toMatch(/overflow-y:\s*auto/);
    expect(body).toMatch(/min-height:\s*0/);
    expect(rule(base, '.sheet__header')).toMatch(/flex:\s*none/);
    expect(rule(base, '.sheet__footer')).toMatch(/flex:\s*none/);
    // A closed dialog stays hidden: only [open] sets display.
    expect(rule(base, '.sheet')).not.toMatch(/display:/);
    for (const selector of ['.sheet', '.sheet__body', '.sheet__footer']) expect(rule(base, selector)).not.toMatch(/\d(?:d|s|l)?vh\b/);
  });

  it('scroll as one when a soft keyboard leaves very little height, so the field gets it all', () => {
    const short = base.slice(base.indexOf('@media (max-height: 15rem) {'));
    expect(short).toMatch(/^@media \(max-height: 15rem\) \{\s*\.sheet\[open\] \{\s*overflow-y:\s*auto;/);
    expect(short).toMatch(/\.sheet__body \{[^}]*overflow:\s*visible/);
  });

  it('put two columns only in the landscape band, as if the wrappers weren’t there elsewhere', () => {
    expect(rule(base, '.sheet__aside,\n.sheet__main')).toMatch(/display:\s*contents/);
    const band = base.slice(base.indexOf(`@media ${LANDSCAPE_BAND} {\n  .sheet--columns {`));
    expect(band).toMatch(/\.sheet--columns \.sheet__columns \{[^}]*display:\s*grid/);
  });

  it('keep every form sheet’s submit button in the footer, tied to its form', () => {
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      if (!text.includes('footer={')) continue;
      // In a file whose sheet has a footer, every submit button in it names its form.
      // A footer ends at the brace indented like its own line.
      const footers = [...text.replace(/\r\n/g, '\n').matchAll(/^( *)footer=\{\n[\s\S]*?\n\1\}$/gm)].map((m) => m[0]);
      expect(footers.length, file).toBe(text.split(/footer=\{\r?\n/).length - 1);
      for (const footer of footers) {
        for (const m of footer.matchAll(/<button[^>]*type="submit"[^>]*>/g)) if (!/form=\{/.test(m[0])) offenders.push(`${file.slice(SRC.length + 1)}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the long form sheets use the footer', () => {
    for (const file of [
      'books/BookSheet.tsx',
      'collections/CollectionForm.tsx',
      'grownups/cards/LibraryCardSheet.tsx',
      'grownups/journeys/CustomJourneyForm.tsx',
      'grownups/tabs/LibrariesTab.tsx',
      'grownups/tabs/LoanEditor.tsx',
      'grownups/tabs/ReadersTab.tsx',
      'notes/NoteEditor.tsx',
      'ui/ConfirmSheet.tsx',
    ]) {
      const text = readFileSync(join(SRC, file), 'utf8');
      expect(text, file).toContain('footer={');
      if (text.includes('<form ')) expect(text, file).toMatch(/<form id=\{formId\}/);
    }
  });
});

describe('toasts (1.50.2)', () => {
  it('stay inside the safe areas, above what --toast-lift clears, and take taps only on themselves', () => {
    const region = rule(base, '.toast-region');
    for (const side of ['top', 'right', 'bottom', 'left']) expect(region).toMatch(new RegExp(`${side}:\\s*max\\(var\\(--space-4\\), env\\(safe-area-inset-${side}\\)`));
    expect(region).toContain('var(--toast-lift, 0px)');
    expect(region).toMatch(/pointer-events:\s*none/);
    expect(rule(base, '.toast')).toMatch(/pointer-events:\s*auto/);
  });

  it('wrap the whole message and never cut it; the buttons go under it', () => {
    const toastCss = base.slice(base.indexOf('.toast-region {'), base.indexOf('.confetti {'));
    expect(toastCss).toContain('.toast__message {');
    expect(toastCss).not.toMatch(/ellipsis|white-space|line-clamp|overflow:\s*hidden/);
    expect(rule(base, '.toast__message')).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule(base, '.toast__body')).toMatch(/flex-wrap:\s*wrap/);
    expect(rule(base, '.toast__close')).toMatch(/width:\s*var\(--tap-target\);\s*height:\s*var\(--tap-target\)/);
  });
});
