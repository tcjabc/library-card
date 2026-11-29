import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import HotAirBalloonScene from '../../screens/journeys/scenes/HotAirBalloonScene';
import LadderToTheMoonScene from '../../screens/journeys/scenes/LadderToTheMoonScene';
import OceanCliffScene from '../../screens/journeys/scenes/OceanCliffScene';
import OceanDeepScene from '../../screens/journeys/scenes/OceanDeepScene';
import RapunzelTowerScene from '../../screens/journeys/scenes/RapunzelTowerScene';
import RedwoodTreeScene from '../../screens/journeys/scenes/RedwoodTreeScene';
import RocketThroughSpaceScene from '../../screens/journeys/scenes/RocketThroughSpaceScene';
import SkyscraperScene from '../../screens/journeys/scenes/SkyscraperScene';
import { SCENE_ART } from '../../screens/journeys/sceneArt';
import { FLOURISH_KINDS } from '../../screens/journeys/scenes/art';
import { FINALE_FLOURISH_START_MS } from '../finale';
import { getJourney } from '../journeys';
import { MAX_LOOPS, SCENES, SCENE_LAYERS, type SceneLayer } from '../scene';

// The scenes' art (src/screens/journeys/scenes), rendered as markup (tests run in Node).

const ART: Record<string, ComponentType<{ layer: SceneLayer; finale?: boolean }>> = {
  hot_air_balloon: HotAirBalloonScene,
  ocean_deep: OceanDeepScene,
  redwood_tree: RedwoodTreeScene,
  ocean_cliff: OceanCliffScene,
  skyscraper: SkyscraperScene,
  rapunzel_tower: RapunzelTowerScene,
  ladder_to_the_moon: LadderToTheMoonScene,
  rocket_through_space: RocketThroughSpaceScene,
};

const markup = (id: string, finale = false) => SCENE_LAYERS.map((layer) => renderToStaticMarkup(createElement(ART[id], { layer, finale }))).join('');

/** Each scene's art (all three layers, without `finale`) as 1.28.0 drew it: sha-256, first 16 hex digits. */
const ART_1_28: Record<string, string> = {
  hot_air_balloon: '551fabe68f662173',
  ocean_deep: '306ae18f45bea9df',
  redwood_tree: 'adf9014893ba957e',
  ocean_cliff: '89747ba4850c660b',
  skyscraper: 'dd9c99b8cb072964',
  rapunzel_tower: '2e87e8c8c38ea056',
  ladder_to_the_moon: '9c438f0557a0fc4e',
  rocket_through_space: '8d5a740f0f851d75',
};

const finaleCss = readFileSync(new URL('../../screens/journeys/journeyFinale.css', import.meta.url), 'utf8');
const tags = (html: string) => (html.match(/<[a-z]+[\s>]/g) ?? []).length;
/** Every flourish piece in a scene's finale markup: its kind and its order (--i). */
const pieces = (html: string) =>
  [...html.matchAll(/<(?:svg|div)\b[^>]*class="[^"]*\bscene-finale--([\w-]+)[^"]*"[^>]*>/g)].map((m) => ({ kind: m[1], i: Number(m[0].match(/--i:(\d+)/)?.[1] ?? 0), tag: m[0] }));

/** The theme's tokens, light and dark, from theme.css itself. */
function themeTokens(): { light: Map<string, string>; dark: Map<string, string> } {
  const css = readFileSync(new URL('../../theme.css', import.meta.url), 'utf8');
  const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');
  const read = (text: string) => new Map([...text.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  return { light: read(css.slice(0, darkAt)), dark: read(css.slice(darkAt)) };
}

describe('the journey scenes', () => {
  it('every journey with a scene config has its art, and the reverse', () => {
    expect(Object.keys(ART).sort()).toEqual(Object.keys(SCENES).sort());
  });

  // 1.27.0: the journey screen and the finale share one map of lazy art (sceneArt.ts).
  it('the shared lazy art map (journey screen and finale) has every scene, and only those', () => {
    expect(Object.keys(SCENE_ART).sort()).toEqual(Object.keys(SCENES).sort());
  });

  // 1.29.0: each scene's finale flourish is drawn only for the finale.
  it('without `finale`, every scene is exactly its 1.28.0 art (the journey screens are unchanged)', () => {
    for (const id of Object.keys(ART)) {
      expect(createHash('sha256').update(markup(id)).digest('hex').slice(0, 16), id).toBe(ART_1_28[id]);
      expect(markup(id), id).not.toContain('scene-finale');
    }
  });

  for (const id of Object.keys(ART)) {
    describe(id, () => {
      const html = markup(id);

      it(`has at most ${MAX_LOOPS} looping shapes (an old tablet keeps up)`, () => {
        const loops = (html.match(/scene-loop /g) ?? []).length;
        expect(loops).toBeGreaterThan(0);
        expect(loops).toBeLessThanOrEqual(MAX_LOOPS);
      });

      it('takes every colour from a --journey-scene-* token: no colour in the art itself', () => {
        expect(html).not.toMatch(/#[0-9a-f]{3,8}\b/i);
        expect(html).not.toMatch(/\b(rgb|hsl)a?\(/i);
        expect(html).not.toMatch(/fill="(?!none)/);
      });

      // 1.29.0: its finale flourish.
      const finale = markup(id, true);

      it('with `finale`: its flourish, at most 15 more elements, no loops of its own, colours from tokens only', () => {
        const added = tags(finale) - tags(html);
        expect(pieces(finale).length).toBeGreaterThan(0);
        expect(added).toBeGreaterThan(0);
        expect(added).toBeLessThanOrEqual(15);
        for (const piece of pieces(finale)) {
          expect(FLOURISH_KINDS as readonly string[], piece.kind).toContain(piece.kind);
          expect(piece.tag, 'a flourish never loops').not.toMatch(/scene-loop/);
        }
        expect(finale).not.toMatch(/#[0-9a-f]{3,8}\b/i);
        expect(finale).not.toMatch(/\b(rgb|hsl)a?\(/i);
        // Its loops are the journey screen's, no more (Rapunzel's swaying flag gives way to the raised one).
        expect((finale.match(/scene-loop /g) ?? []).length).toBeLessThanOrEqual((html.match(/scene-loop /g) ?? []).length);
      });

      it('with `finale`: every piece starts at 0.9 s or later and is done by 2.2 s, before the card (2.4 s)', () => {
        const { light } = themeTokens();
        const ms = (token: string) => {
          const m = (light.get(token) ?? '').match(/^([\d.]+)(ms|s)$/);
          if (!m) throw new Error(`no ${token}`);
          return Number(m[1]) * (m[2] === 's' ? 1000 : 1);
        };
        const start = ms('--finale-flourish-start');
        expect(start).toBe(FINALE_FLOURISH_START_MS);
        const stagger = ms('--finale-flourish-stagger');
        for (const piece of pieces(finale)) {
          const begins = start + piece.i * stagger;
          expect(begins, piece.kind).toBeGreaterThanOrEqual(900);
          expect(begins + ms(`--duration-finale-${piece.kind}`), `${piece.kind} #${piece.i}`).toBeLessThanOrEqual(2200);
        }
      });

      it('every token it uses has a light and a dark value in theme.css', () => {
        const { light, dark } = themeTokens();
        const used = new Set([...`${html}${finale}`.matchAll(/var\((--journey-scene-[\w-]+)\)/g)].map((m) => m[1]));
        expect(used.size).toBeGreaterThan(5);
        for (const token of used) {
          expect(light.has(token), `${token} (light)`).toBe(true);
          expect(dark.has(token), `${token} (dark)`).toBe(true);
        }
      });
    });
  }

  it('the scene journeys have dark values for their theme colours too, still 4.5:1 with white text', () => {
    const { light, dark } = themeTokens();
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const id of Object.keys(SCENES)) {
      const token = getJourney(id)!.colorVar;
      for (const theme of [light, dark]) {
        const value = theme.get(token)!;
        expect(value, token).toMatch(/^#[0-9a-f]{6}$/i);
        expect(1.05 / (luminance(value) + 0.05)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('every loop kind the art uses has its animation in journeyScene.css', () => {
    const css = readFileSync(new URL('../../screens/journeys/journeyScene.css', import.meta.url), 'utf8');
    const kinds = new Set(Object.keys(ART).flatMap((id) => [...markup(id).matchAll(/scene-loop--([\w-]+)/g)].map((m) => m[1])));
    for (const kind of kinds) expect(css, kind).toContain(`.journey-scene--loops .scene-loop--${kind}`);
  });

  // 1.29.0: the flourishes' stylesheet: one-shot, from a `from`-only keyframe to the finished resting style.
  it('every flourish kind has its one-shot rule while the finale plays, from a `from`-only keyframe', () => {
    const used = new Set(Object.keys(ART).flatMap((id) => pieces(markup(id, true)).map((p) => p.kind)));
    expect([...used].sort()).toEqual([...FLOURISH_KINDS].sort());
    for (const kind of FLOURISH_KINDS) {
      const rule = finaleCss.match(new RegExp(`\\.journey-finale--flourish \\.scene-finale--${kind} \\{([^}]*)\\}`));
      expect(rule?.[1], kind).toMatch(new RegExp(`animation: finale-${kind} var\\(--duration-finale-${kind}\\) [a-z-]+ calc\\(var\\(--i, 0\\) \\* var\\(--finale-flourish-stagger\\)\\) backwards;`));
      const frames = finaleCss.match(new RegExp(`@keyframes finale-${kind} \\{([\\s\\S]*?)\\n\\}`));
      expect(frames?.[1], kind).toBeDefined();
      // Only a `from`: the end of each animation is the element's resting (finished) style.
      expect(frames![1].match(/^\s*(from|to|\d+%)\s*\{/gm), kind).toEqual([expect.stringMatching(/from/)]);
      const props = new Set([...frames![1].matchAll(/([a-z-]+):/g)].map((m) => m[1]));
      for (const prop of props) expect(['transform', 'opacity'], `${kind}: ${prop}`).toContain(prop);
    }
  });

  it('flourishes animate only once the flourish has started; before it, at the party, still, or with reduced motion they show as the art or finished', () => {
    for (const rule of finaleCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [, selector, body] = rule;
      if (!/scene-finale/.test(selector) || !/\banimation/.test(body)) continue;
      if (/animation: none/.test(body)) continue;
      expect(selector.trim()).toMatch(/^\.journey-finale--flourish \.scene-finale--[\w-]+$/);
    }
    expect(finaleCss).toMatch(/\.journey-finale--party \.scene-finale,\s*\.journey-finale--still \.scene-finale \{\s*animation: none;/);
    // Before 0.9 s: the lifted pieces and the lid are the art as it was; the rest unseen.
    expect(finaleCss).toMatch(/:not\(\.journey-finale--still\) \.scene-finale \{\s*visibility: hidden;/);
    expect(finaleCss).toMatch(/:not\(\.journey-finale--still\) \.scene-finale--open \{\s*visibility: visible;\s*transform: none;/);
    expect(finaleCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.journey-finale \.scene-finale \{\s*animation: none;/);
  });

  it('the backing behind text and dots over a scene, and the path, have both values', () => {
    const { light, dark } = themeTokens();
    for (const token of ['--journey-scene-backing', '--journey-scene-path', '--journey-scene-faint']) {
      expect(light.has(token)).toBe(true);
      expect(dark.has(token)).toBe(true);
    }
  });
});
