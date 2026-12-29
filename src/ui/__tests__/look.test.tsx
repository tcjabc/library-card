import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GROWN_UP_PAGES, GROWN_UP_TABS, parseGrownUpsPath } from '../../grownups/helpers';
import { Icon } from '../Icon';
import { ICONS } from '../icons';
import { lookFor } from '../look';

const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

describe('the look', () => {
  it('is plain in the grown-ups’ space and the developer tools, whoever is signed in', () => {
    for (const path of ['/grownups', '/grownups/home', '/dev', '/dev/redwood']) {
      expect(lookFor(path, null)).toBe('plain');
      expect(lookFor(path, { kind: 'child' })).toBe('plain');
    }
  });

  it('follows the reader elsewhere, and is never plain on the sign-in screen', () => {
    expect(lookFor('/shelf', { kind: 'grown_up' })).toBe('plain');
    expect(lookFor('/shelf', { kind: 'child' })).toBe('kids');
    expect(lookFor('/', { kind: 'grown_up' })).toBe('kids');
    expect(lookFor('/scan', { kind: 'grown_up' })).toBe('kids');
  });

  it('gives every colour it changes a dark version', () => {
    const css = read('src/theme.css');
    const [light, dark] = css.split("[data-look='plain'] {").slice(1).map((part) => part.slice(0, part.indexOf('}')));
    const names = (block: string) => new Set([...block.matchAll(/(--color-[\w-]+):\s*#/g)].map((m) => m[1]));
    for (const name of names(light)) expect(names(dark), name).toContain(name);
  });
});

describe('icons', () => {
  it('are decoration: hidden from screen readers, in the text’s colour', () => {
    const html = renderToStaticMarkup(<Icon name="home" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(ICONS.home);
  });
});

describe('the grown-ups’ pages', () => {
  it('each belong to one of the four tabs, and old addresses still open', () => {
    for (const tab of Object.values(GROWN_UP_PAGES)) expect(GROWN_UP_TABS).toContain(tab);
    expect(parseGrownUpsPath('/grownups/readers')).toBe('family');
    expect(parseGrownUpsPath('/grownups/loans')).toBe('loans');
    expect(parseGrownUpsPath('/grownups/toString')).toBeNull();
  });
});

describe('no journeys for grown-ups (1.66.0)', () => {
  it('no screen, no celebration and no "Pick a journey" after a read', () => {
    const app = read('src/App.tsx');
    expect(app).toMatch(/reader\.kind === 'grown_up' \? <GoTo path=\{tabPath\('home'\)\} \/> : <JourneyGallery/);
    expect(app).toMatch(/reader\.kind === 'grown_up' \? \(\s*<GoTo path=\{tabPath\('home'\)\} \/>\s*\) : \(\s*<Suspense .*\s*<JourneyScreen/);
    expect(read('src/screens/journeys/CelebrationHost.tsx')).toMatch(/active\.kind === 'grown_up'\) return null/);
    expect(read('src/books/useReadAction.tsx')).toMatch(/reader\.kind === 'grown_up' \? Promise\.resolve\(false\)/);
  });
});
