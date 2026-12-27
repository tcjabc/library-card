import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { filterBooks } from '../../booksView';
import { defaultBorrower, whatIsIt } from '../whatIsIt';

const out = { returned_at: null };
const back = { returned_at: '2026-12-01T10:00:00.000Z' };

describe('the one Scan button', () => {
  it('offers a return first for a library book that is out, even one that is also at home', () => {
    expect(whatIsIt({ loans: [back, out], inHome: false })).toBe('out');
    expect(whatIsIt({ loans: [out], inHome: true })).toBe('out');
  });

  it('knows a shelf book, and takes a book returned before as new', () => {
    expect(whatIsIt({ loans: [], inHome: true })).toBe('home');
    expect(whatIsIt({ loans: [back], inHome: false })).toBe('new');
  });

  it('borrows for the last one picked, else the signed-in grown-up, else the only reader, else asks', () => {
    expect(defaultBorrower(['a', 'b', 'mum'], 'b', 'mum')).toBe('b');
    expect(defaultBorrower(['a', 'b', 'mum'], null, 'mum')).toBe('mum');
    expect(defaultBorrower(['a', 'mum'], 'gone', 'mum')).toBe('mum');
    expect(defaultBorrower(['a'], null, null)).toBe('a');
    expect(defaultBorrower(['a', 'b'], null, null)).toBeNull();
  });

  it('stops the camera while another sheet is over it', () => {
    const src = readFileSync('src/grownups/scan/ScanAnything.tsx', 'utf8');
    expect(src).toMatch(/const covered = edit !== null \|\| same !== null \|\| newSet !== null \|\| openSet !== null;/);
  });
});

describe('Not read by you', () => {
  it('keeps the books the signed-in grown-up hasn’t read, whoever else has', () => {
    const books = [
      { title: 'A', addedAt: '', reads: 3, coverUrl: null },
      { title: 'B', addedAt: '', reads: 1, coverUrl: null },
    ];
    expect(filterBooks(books, 'unreadMe', (b) => b.title === 'B').map((b) => b.title)).toEqual(['A']);
  });
});
