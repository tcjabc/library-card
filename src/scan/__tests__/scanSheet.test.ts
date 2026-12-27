import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LANDSCAPE_BAND } from '../../ui/layoutBands';
import { ScanSheet } from '../ScanSheet';

// Every scan happens in one sheet that fits every screen: the camera takes a fixed share of the
// sheet, whatever its state, and only the info side scrolls (docs/layout.md, "The scan sheet").

const SRC = join(__dirname, '../..');
const css = readFileSync(join(SRC, 'scan/scanSheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const markup = (props: { camera: ReactNode; hint?: string; footer?: ReactNode; children?: ReactNode }) =>
  renderToStaticMarkup(createElement(ScanSheet, { title: 'Scan', onClose: () => {}, ...props }));

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : tsxFiles(path);
    return name.endsWith('.tsx') ? [path] : [];
  });
}
const files = tsxFiles(SRC).map((path) => ({ name: path.slice(SRC.length + 1).replace(/\\/g, '/'), text: readFileSync(path, 'utf8') }));

describe('the scan sheet', () => {
  it('has the same slot for the camera with it on or off, and the actions outside what scrolls', () => {
    const on = markup({ camera: createElement('video'), hint: 'Point it', footer: 'Add', children: 'Found' });
    expect(on).toContain('class="sheet sheet--scan"');
    expect(on).toContain('<div class="scan-sheet__camera"><video></video></div>');
    expect(on).toContain('<div class="scan-sheet__info"><p class="scan-sheet__hint">Point it</p>Found</div><div class="scan-sheet__footer" data-toast-clear="true">Add</div>');
    const off = markup({ camera: 'off', hint: 'Point it', children: 'Found' });
    expect(off).toContain('<div class="scan-sheet__camera"><div class="scan-sheet__off">');
    expect(off).not.toContain('Point it');
    expect(off).not.toContain('scan-sheet__footer');
  });

  it('is a plain sheet for a step without a camera', () => {
    const plain = markup({ camera: null, hint: 'Point it', footer: 'Borrow', children: 'Which library?' });
    expect(plain).toContain('class="sheet"');
    expect(plain).toContain('<div class="sheet__body">Which library?</div><div class="sheet__footer"');
    expect(plain).not.toContain('Point it');
  });

  it('sizes the camera by the room in the sheet, never by the screen’s height', () => {
    expect(css).not.toMatch(/\d(?:d|s|l)?vh\b/);
    expect(css).not.toContain('--scanner-max-height');
    expect(css).toMatch(/\.sheet\.sheet--scan \{\s*height: calc\(100% - var\(--sheet-inset\)\)/);
    expect(css).toMatch(/grid-template-rows: minmax\(0, 11fr\) minmax\(0, 9fr\)/);
    const band = css.slice(css.indexOf(`@media ${LANDSCAPE_BAND}`));
    expect(band).toMatch(/grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/);
  });

  it('has the camera on the left in landscape, clear of the phone’s cutout', () => {
    // First in the markup and never reordered: on the left in the band, on top elsewhere.
    expect(markup({ camera: 'off', children: 'Found' })).toMatch(/<div class="sheet__body"><div class="scan-sheet__camera">/);
    expect(css).not.toMatch(/\border:/);
    expect(css).toContain('padding-left: max(var(--space-4), env(safe-area-inset-left))');
    expect(css).toContain('padding-right: max(var(--space-4), env(safe-area-inset-right))');
  });

  it('is where every camera is, apart from a reader’s card on the splash', () => {
    const cameras = files.filter((f) => /<(Book)?Scanner\b/.test(f.text)).map((f) => f.name);
    expect(cameras.sort()).toEqual([
      'books/useBookFinder.tsx',
      'grownups/scan/ScanAnything.tsx',
      'grownups/sync/JoinSheet.tsx',
      'scan/BookScanner.tsx',
      'scan/ScanOneSheet.tsx',
      'screens/Splash.tsx',
      'screens/library/BorrowSheet.tsx',
      'screens/library/ReturnSheet.tsx',
    ]);
    for (const { name, text } of files) {
      if (!cameras.includes(name) || ['books/useBookFinder.tsx', 'scan/BookScanner.tsx', 'screens/Splash.tsx'].includes(name)) continue;
      expect(text, name).toContain('<ScanSheet');
      expect(text, name).not.toMatch(/<(Book)?Scanner\b(?![^>]*hint=\{null\})/);
    }
  });

  it('opens beside a form’s sheet, never in its body, so the fields stay as typed', () => {
    const over = files.filter((f) => /<(ScanOneSheet|BookFinderSheet|ScanIntoSet)$|<(ScanOneSheet|BookFinderSheet|ScanIntoSet)\s/m.test(f.text));
    expect(over.map((f) => f.name).sort()).toEqual([
      'collections/CollectionEditor.tsx',
      'collections/CollectionForm.tsx',
      'grownups/cards/LibraryCardSheet.tsx',
      'grownups/tabs/LibrariesTab.tsx',
      'grownups/tabs/LoanEditor.tsx',
    ]);
    for (const { name, text } of over) {
      const at = text.search(/<(ScanOneSheet|BookFinderSheet|ScanIntoSet)\b/);
      const before = text.slice(0, at);
      expect(before.lastIndexOf('</Sheet>'), name).toBeGreaterThan(before.lastIndexOf('<Sheet'));
      expect(before.lastIndexOf('</form>'), name).toBeGreaterThan(before.lastIndexOf('<form') - (name.endsWith('CollectionEditor.tsx') ? Infinity : 0));
    }
  });

  it('closes with Back through the same history entry as the book view', () => {
    for (const name of ['scan/ScanSheet.tsx', 'ui/BookFocus.tsx']) {
      const { text } = files.find((f) => f.name === name)!;
      expect(text, name).toContain('useBackClose(dialog, onClose)');
      expect(text, name).not.toContain('pushState');
    }
  });
});
