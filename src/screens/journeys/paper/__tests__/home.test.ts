import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAPER_THEMES } from '../../../../journeys/paperThemes';
import { homePictures } from '../homePictures';
import { loadPaper } from '../loadPaper';
import { pictureNames } from '../pictures';

describe('a child’s home in their journey’s scene', () => {
  it.each(PAPER_THEMES)('%s: only pictures the journey screen has too, and its traveller', async (theme) => {
    const art = await loadPaper(theme);
    const known = pictureNames(art, false);
    for (const steps of [5, 15, 30]) {
      const { behind, traveller } = homePictures(art.scene, steps);
      expect(behind[0]).toBe(art.scene.sky.pic);
      expect(traveller.length).toBeGreaterThan(0);
      for (const name of [...behind, ...traveller]) expect(known, name).toContain(name);
    }
  });

  it('is loaded on its own, and home goes on without it when it can’t be', () => {
    const hub = readFileSync('src/screens/Hub.tsx', 'utf8');
    const hook = readFileSync('src/screens/useHomeScene.ts', 'utf8');
    expect(hub).not.toMatch(/import .*journeys\/paper\//);
    expect(hook).toMatch(/^import type .*paper\/pictures/m);
    expect(hook).toContain('() => {},\n'.replace('\n', hook.includes('\r\n') ? '\r\n' : '\n'));
  });
});
