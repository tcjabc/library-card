import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAPER_THEMES } from '../../../../journeys/paperThemes';
import { homeArt } from '../homeArt';
import { HOME_SCENES, homePictures, NO_JOURNEY } from '../homeScenes';
import { pictureTotals } from '../pictures';

describe('a child’s home in their journey’s scene', () => {
  it('every paper journey has a sky and a hero of its own, over the same meadow (or its rooftops)', () => {
    expect(Object.keys(HOME_SCENES).sort()).toEqual([...PAPER_THEMES].sort());
    const css = readFileSync('src/screens/hub.css', 'utf8');
    for (const theme of PAPER_THEMES) {
      expect(HOME_SCENES[theme]?.hero.length, theme).toBeGreaterThan(0);
      if (theme !== 'hot_air_balloon') expect(css).toContain(`.hub[data-journey='${theme}'] {`);
    }
    expect(NO_JOURNEY.hero).toEqual([]);
  });

  it.each([...PAPER_THEMES.map((theme) => [theme, HOME_SCENES[theme] ?? NO_JOURNEY] as const), ['none', NO_JOURNEY] as const])(
    '%s: its pictures are all there, and only a few',
    (_, art) => {
      const wanted = homePictures(art);
      for (const name of wanted) {
        expect(homeArt.list[name], name).toBeDefined();
        for (const scale of ['1.5', '2'] as const) expect(homeArt.urls[`./${homeArt.list[name].files[scale].file}`], name).toBeTruthy();
      }
      expect(wanted.length).toBeLessThanOrEqual(16);
      expect(pictureTotals(homeArt, wanted, '2').bytes).toBeLessThan(350 * 1024);
    },
  );

  it('is loaded on its own, and home goes on without it when it can’t be', () => {
    const hub = readFileSync('src/screens/Hub.tsx', 'utf8');
    const hook = readFileSync('src/screens/useHomeScene.ts', 'utf8').replace(/\r\n/g, '\n');
    expect(hub).not.toMatch(/import .*journeys\/paper\//);
    expect(hook).not.toMatch(/^import .*journeys\/paper/m);
    expect(hook).toContain('() => {},\n');
  });

  it('the stand-in pictures are named in one stylesheet, and precached', () => {
    const css = readFileSync('src/ui/standins/standins.css', 'utf8');
    const list = Object.values(JSON.parse(readFileSync('src/ui/standins/pictures.json', 'utf8')) as Record<string, { files: Record<string, { file: string }> }>);
    expect(list.length).toBeGreaterThan(0);
    for (const { files } of list) for (const { file } of Object.values(files)) expect(css).toContain(`url('./${file}')`);
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("'assets/standin-*.webp'");
  });
});
