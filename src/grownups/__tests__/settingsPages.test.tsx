import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { GROWN_UP_PAGES, parseGrownUpsPath, tabPath } from '../helpers';
import { strings } from '../../strings';

const read = (file: string) => readFileSync(`src/grownups/${file}`, 'utf8');

describe('the pages under Family and Settings', () => {
  const pages = Object.keys(GROWN_UP_PAGES) as (keyof typeof GROWN_UP_PAGES)[];

  it('each has an address, a title, and a way in', () => {
    const links = ['tabs/SettingsTab.tsx', 'tabs/ReadersTab.tsx', 'tabs/HomeTab.tsx'].map(read).join('\n');
    for (const page of pages) {
      expect(parseGrownUpsPath(tabPath(page))).toBe(page);
      expect(strings.grownups.parts[page]).toBeTruthy();
      const tab = GROWN_UP_PAGES[page];
      if (page !== tab && tab !== 'books') expect(links, page).toContain(`tabPath('${page}'`);
    }
  });

  it('Settings shows something for each of its pages', () => {
    const settings = read('tabs/SettingsTab.tsx');
    for (const page of pages.filter((p) => GROWN_UP_PAGES[p] === 'settings' && p !== 'libraries')) expect(settings, page).toContain(`page === '${page}'`);
  });
});

describe('the test switches', () => {
  it('counts what differs from a family’s device, and turning them off puts it all back', async () => {
    const { turnOffTestSwitches } = await import('../../dev/testSwitches');
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    vi.stubGlobal('window', { localStorage: storage, sessionStorage: storage });
    const { writeStackSky, readStackSky } = await import('../../staircase/skySetting');
    const { writeStackSlow } = await import('../../staircase/slowSetting');
    writeStackSky(false);
    writeStackSlow(true);
    expect(data.size).toBe(2);
    turnOffTestSwitches();
    expect(data.size).toBe(0);
    expect(readStackSky()).toBe(true);
    vi.unstubAllGlobals();
  });
});
