import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { realBufferAt } from '../spineLayout';

// The Real 3D row (an experiment behind the developer bar's Books switch, off by default): every
// book on screen and a buffer each side as a real 3D box with only the faces the camera sees.
const theme = readFileSync('src/theme.css', 'utf8');
const dark = theme.slice(theme.indexOf('@media (prefers-color-scheme: dark)'));
const css = readFileSync('src/books/shelf/spineShelf.css', 'utf8');
const page = readFileSync('src/books/shelf/SpineShelfPage.tsx', 'utf8');
const shelf = readFileSync('src/books/shelf/SpineShelf.tsx', 'utf8');
const books = readFileSync('src/books/shelf/RowBooks.tsx', 'utf8');
const book3d = readFileSync('src/books/shelf/SpineBook3D.tsx', 'utf8');
const en = readFileSync('src/strings/en.ts', 'utf8');
const row = readFileSync('src/books/shelf/SpineRow.tsx', 'utf8');

describe('the Real 3D row (developer bar, an experiment)', () => {
  it('is off unless picked: Flat spines by default, kept for the tab only (the page’s own choices), never a setting', () => {
    expect(page).toContain("tiers: 'two', neighbours: null, variation: true, books: 'flat' };");
    expect(page).toContain("books: saved?.books === 'real' ? 'real' : fallback.books,");
    expect(page).toContain("real: choices.books === 'real'");
    expect(shelf).toContain('real = false }: SpineShelfProps');
    for (const key of ['spineBooks', 'spineBooksFlat', 'spineBooksReal']) expect(en, key).toMatch(new RegExp(`\\b${key}: '`));
    expect(en).toContain("spineBooksFlat: 'Flat spines',");
    expect(en).toContain("spineBooksReal: 'Real 3D',");
  });

  it('draws the books on screen and the token’s buffer each side (4), stepping down on a slow device: fewer, then flat', () => {
    expect(theme).toContain('--spine-real-buffer: 4;');
    expect(shelf).toContain('real={real ? realBuffer : 0}');
    expect(realBufferAt(0, 4)).toBe(4);
    expect(realBufferAt(1, 4)).toBe(1);
    expect(realBufferAt(2, 4)).toBe(-1);
    expect(realBufferAt(5, 4)).toBe(-1);
    expect(realBufferAt(0, 0)).toBe(-1);
    // The Real 3D row steps down before the 3D books while moving do.
    expect(books).toMatch(/if \(live\.current\.buffer >= 0\) setRealStep\(\(c\) => c \+ 1\);\s*else setMotionBooks/);
  });

  it('only the faces the camera sees: spine, top and front cover; no back, no fore-edge', () => {
    expect(book3d).toContain('{!seen && <span className="book3d__face book3d__back"');
    expect(book3d).toContain('{!seen && <span className="book3d__face book3d__edge" />}');
    expect(books).toContain('seen={buffer >= 0}');
  });

  it('finds the books on screen by walking out from the middle (past the camera a book’s box can wrap round)', () => {
    const walk = row.slice(row.indexOf('onScreen: () => {'), row.indexOf('return [from, to];'));
    expect(walk).toContain('Math.round(fractionalIndex(m.centres, middle()))');
    expect(walk).toContain('if (r.right <= left || r.left > edge) break;');
    expect(walk).toContain('if (r.left >= right || r.left < edge) break;');
    expect(walk).not.toContain('>> 1');
  });

  it('keeps real boxes apart where flat spines may overlap: shared room for two leaners, less lean beside a moving book', () => {
    expect(row).toContain("const share = (m.drawn[j]?.lean ?? 0) > 0 && m.drawn[j].side === -d.side ? 2 : 1;");
    expect(row).toContain('realLean = Math.min(lean, leanAngle(((theirs - mine) * d.side - m.clear) / share, contact, 0, d.lean));');
    // Only the box's lean changes beside a moving book: the flat spine stays as drawn at rest.
    expect(row).toContain("draw(el, { flat: m.base[j] ?? '', follow: poseOf(m, j, where, position).follow });");
  });

  it('has no layer of its own but the books out of the row, and page blocks in both themes', () => {
    expect(css).toMatch(/\.spine-row__layer--real \.book3d \{\s*will-change: auto;\s*\}/);
    expect(books).toContain("put(book, 'willChange', 'auto');");
    expect(books).toContain("if (realOn) put(book, 'willChange', 'transform');");
    for (const token of ['--spine-real-pages', '--spine-real-page-line']) {
      expect(theme.slice(0, theme.indexOf('@media (prefers-color-scheme: dark)')), token).toContain(`${token}: `);
      expect(dark, token).toContain(`${token}: `);
      expect(css).toContain(`var(${token})`);
    }
  });
});
