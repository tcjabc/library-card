import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Decor } from '../../staircase/drawBudget';
import { LAUNCH_PALETTE_SIZE, fallbackEntry, launchBookColours, launchBookToken } from '../launchPalette';
import {
  LAUNCH_BOOKS,
  LAUNCH_CAP_MS,
  LAUNCH_SAFETY_MS,
  LAUNCH_SEEN_KEY,
  LAUNCH_TIMING,
  LAUNCH_ZOOM_CAP,
  LAUNCH_ZOOM_FILL,
  LAUNCH_ZOOM_MIN,
  isSplashHash,
  launchEndsAt,
  launchMode,
  launchStep,
  launchZoom,
  launchZoomTransform,
  type LaunchBox,
  type LaunchContext,
  type LaunchMode,
  type LaunchPhase,
} from '../launchRule';

// 1.22.0: the launch shelf in the splash header (docs/launch.md).

const cold: LaunchContext = { hash: '', navigationType: 'navigate', seen: false, decor: 'full', reducedMotion: false };

describe('launchMode: it plays only on a cold start at the splash', () => {
  it('a fresh launch at the splash builds the whole shelf', () => {
    expect(launchMode(cold)).toBe('full');
    expect(launchMode({ ...cold, hash: '#/' })).toBe('full');
    expect(launchMode({ ...cold, hash: '#' })).toBe('full');
  });

  it('every combination of hash, navigation type and session flag', () => {
    const hashes = ['', '#', '#/', '#/scan', '#/card/abc', '#/hub', '#/?x=1', '#/grownups/settings'];
    const types = ['navigate', 'reload', 'back_forward', 'prerender', null];
    for (const hash of hashes)
      for (const navigationType of types)
        for (const seen of [false, true]) {
          const expected = isSplashHash(hash) && (navigationType === 'navigate' || navigationType === null) && !seen ? 'full' : 'still';
          expect(launchMode({ ...cold, hash, navigationType, seen }), `${hash} ${navigationType} ${seen}`).toBe(expected);
        }
  });

  it('deep links never play it: a card link, the scanner, any other route', () => {
    for (const hash of ['#/card/token123', '#/scan', '#/scan?reader=r1', '#/journey', '#/dev']) expect(launchMode({ ...cold, hash })).toBe('still');
  });

  it('reloads (an update, "Check for updates", the database upgrade) and back/forward never replay it', () => {
    expect(launchMode({ ...cold, navigationType: 'reload' })).toBe('still');
    expect(launchMode({ ...cold, navigationType: 'back_forward' })).toBe('still');
  });

  it('once it has played in this tab (the session flag), never again', () => {
    expect(launchMode({ ...cold, seen: true })).toBe('still');
    expect(LAUNCH_SEEN_KEY.startsWith('library-card:')).toBe(true);
  });

  it('the motion rules: None or reduced motion show the finished shelf; Reduced fades the books in', () => {
    const decors: Decor[] = ['full', 'reduced', 'none'];
    const expect_: Record<Decor, LaunchMode> = { full: 'full', reduced: 'reduced', none: 'still' };
    for (const decor of decors) {
      expect(launchMode({ ...cold, decor })).toBe(expect_[decor]);
      expect(launchMode({ ...cold, decor, reducedMotion: true })).toBe('still');
    }
  });
});

describe('launchStep: idle → playing → done', () => {
  it('start plays, or is done at once for the finished shelf', () => {
    expect(launchStep('idle', { type: 'start', mode: 'full' })).toBe('playing');
    expect(launchStep('idle', { type: 'start', mode: 'reduced' })).toBe('playing');
    expect(launchStep('idle', { type: 'start', mode: 'still' })).toBe('done');
  });

  it('a skip or the end finishes it; done stays done; a second start changes nothing', () => {
    expect(launchStep('playing', { type: 'skip' })).toBe('done');
    expect(launchStep('playing', { type: 'end' })).toBe('done');
    expect(launchStep('playing', { type: 'start', mode: 'full' })).toBe('playing');
    const events = [{ type: 'start', mode: 'full' }, { type: 'skip' }, { type: 'end' }] as const;
    for (const event of events) expect(launchStep('done' as LaunchPhase, event)).toBe('done');
    expect(launchStep('idle', { type: 'skip' })).toBe('done');
  });
});

describe('timing', () => {
  it('Full is done by about 1.8 s and Reduced by about 0.6 s, both within the 2 s cap', () => {
    expect(launchEndsAt('full')).toBeLessThanOrEqual(LAUNCH_TIMING.total);
    expect(LAUNCH_TIMING.total).toBeLessThanOrEqual(LAUNCH_CAP_MS);
    expect(launchEndsAt('full')).toBeGreaterThan(1500);
    expect(launchEndsAt('reduced')).toBeLessThanOrEqual(600);
    expect(launchEndsAt('still')).toBe(0);
  });

  it('1.28.0’s phases: sides 0–250 ms, boards 100–360 ms, books from 250 ms, 40 ms apart, 380 ms each (done at 1,310 ms)', () => {
    const t = LAUNCH_TIMING;
    expect(t.side).toBe(250);
    expect(t.boardsStart).toBe(100);
    expect(t.boardsStart + 2 * t.stagger + t.board).toBe(360);
    expect([t.booksStart, t.stagger, t.drop]).toEqual([250, 40, 380]);
    expect(t.booksStart + (LAUNCH_BOOKS - 1) * t.stagger + t.drop).toBe(1310);
  });

  it('the zoom out 1,150–1,800 ms and the content’s fade 1,350–1,800 ms end the intro, within the 2 s cap', () => {
    const t = LAUNCH_TIMING;
    expect([t.zoomStart, t.zoomStart + t.zoom]).toEqual([1150, 1800]);
    expect([t.contentStart, t.contentStart + t.content]).toEqual([1350, 1800]);
    // The books are all in before the shelf has finished shrinking, and the content comes in while it settles.
    expect(t.booksStart + (LAUNCH_BOOKS - 1) * t.stagger + t.drop).toBeLessThan(t.zoomStart + t.zoom);
    expect(t.contentStart).toBeGreaterThan(t.zoomStart);
    expect(launchEndsAt('full')).toBe(t.total);
    expect(t.total).toBeLessThanOrEqual(LAUNCH_CAP_MS);
    // The safety net (animations that never report back) is well after the real end.
    expect(LAUNCH_SAFETY_MS).toBeGreaterThan(t.total + 500);
  });

  it('the CSS tokens say the same as the constants', () => {
    const css = readFileSync(new URL('../../theme.css', import.meta.url), 'utf8');
    const ms = (name: string) => {
      const m = css.match(new RegExp(`--${name}:\\s*([\\d.]+)(ms|s);`));
      if (!m) throw new Error(`no --${name}`);
      return Number(m[1]) * (m[2] === 's' ? 1000 : 1);
    };
    const t = LAUNCH_TIMING;
    expect(ms('duration-launch')).toBe(t.total);
    expect(ms('duration-launch-side')).toBe(t.side);
    expect(ms('duration-launch-board')).toBe(t.board);
    expect(ms('duration-launch-drop')).toBe(t.drop);
    expect(ms('duration-launch-fade')).toBe(t.fade);
    expect(ms('launch-boards-start')).toBe(t.boardsStart);
    expect(ms('launch-books-start')).toBe(t.booksStart);
    expect(ms('launch-stagger')).toBe(t.stagger);
    expect(ms('launch-fade-stagger')).toBe(t.fadeStagger);
    expect(ms('launch-zoom-start')).toBe(t.zoomStart);
    expect(ms('duration-launch-zoom')).toBe(t.zoom);
    expect(ms('launch-content-start')).toBe(t.contentStart);
    expect(ms('duration-launch-content')).toBe(t.content);
  });
});

// 1.28.0: the shelf starts large in the middle of the view and zooms out into its place.
describe('launchZoom', () => {
  const REM = 16;
  // The shelf's finished box as the splash lays it out: 15 × 6 rem centred under the page's top
  // padding (1 rem); a phone on its side: 9 × 3.5 rem in a one-row header.
  const shelfIn = (view: { width: number; height: number }, compact = false): LaunchBox => {
    const width = (compact ? 9 : 15) * REM;
    const height = (compact ? 3.5 : 6) * REM;
    return { left: (view.width - width) / 2, top: REM, width, height };
  };
  const VIEWS = {
    'small phone portrait': { width: 320, height: 568 },
    'phone portrait': { width: 393, height: 704 },
    'phone landscape': { width: 851, height: 393, compact: true },
    'tablet portrait': { width: 800, height: 1100 },
    'tablet landscape': { width: 1280, height: 620 },
    desktop: { width: 1280, height: 800 },
  } as const;

  /** The shelf's box partway through the zoom (p 0: start, 1: its place), as the transform puts it. */
  const at = (box: LaunchBox, zoom: { scale: number; dx: number; dy: number }, p: number): LaunchBox => {
    const scale = zoom.scale + (1 - zoom.scale) * p;
    const cx = box.left + box.width / 2 + zoom.dx * (1 - p);
    const cy = box.top + box.height / 2 + zoom.dy * (1 - p);
    return { left: cx - (box.width * scale) / 2, top: cy - (box.height * scale) / 2, width: box.width * scale, height: box.height * scale };
  };

  for (const [name, view] of Object.entries(VIEWS)) {
    it(`${name}: starts larger (at most ${LAUNCH_ZOOM_CAP}×), centred, and stays inside the view all the way`, () => {
      const box = shelfIn(view, 'compact' in view);
      const zoom = launchZoom(box, view);
      expect(zoom).not.toBeNull();
      if (!zoom) return;
      expect(zoom.scale).toBeGreaterThanOrEqual(LAUNCH_ZOOM_MIN);
      expect(zoom.scale).toBeLessThanOrEqual(LAUNCH_ZOOM_CAP);
      const start = at(box, zoom, 0);
      expect(start.left + start.width / 2).toBeCloseTo(view.width / 2, 0);
      expect(start.top + start.height / 2).toBeCloseTo(view.height / 2, 0);
      expect(start.width).toBeLessThanOrEqual(LAUNCH_ZOOM_FILL.width * view.width + 0.5);
      expect(start.height).toBeLessThanOrEqual(LAUNCH_ZOOM_FILL.height * view.height + 0.5);
      for (let p = 0; p <= 1.0001; p += 0.05) {
        const b = at(box, zoom, p);
        expect(b.left, `p ${p}`).toBeGreaterThanOrEqual(-0.5);
        expect(b.top, `p ${p}`).toBeGreaterThanOrEqual(-0.5);
        expect(b.left + b.width, `p ${p}`).toBeLessThanOrEqual(view.width + 0.5);
        expect(b.top + b.height, `p ${p}`).toBeLessThanOrEqual(view.height + 0.5);
      }
    });
  }

  it('the scale on each: phones grow it about 1.2–1.5× (width-bound), tablets and desktops reach the cap', () => {
    const scale = (key: keyof typeof VIEWS) => launchZoom(shelfIn(VIEWS[key], 'compact' in VIEWS[key]), VIEWS[key])!.scale;
    expect(scale('small phone portrait')).toBeCloseTo(1.2, 2);
    expect(scale('phone portrait')).toBeCloseTo(1.474, 2);
    expect(scale('phone landscape')).toBe(LAUNCH_ZOOM_CAP);
    expect(scale('tablet portrait')).toBe(LAUNCH_ZOOM_CAP);
    expect(scale('tablet landscape')).toBe(LAUNCH_ZOOM_CAP);
    expect(scale('desktop')).toBe(LAUNCH_ZOOM_CAP);
  });

  it(`below ${LAUNCH_ZOOM_MIN}× it doesn't zoom (the shelf just builds in its place)`, () => {
    const view = { width: 280, height: 600 };
    expect((LAUNCH_ZOOM_FILL.width * view.width) / (15 * REM)).toBeLessThan(LAUNCH_ZOOM_MIN);
    expect(launchZoom(shelfIn(view), view)).toBeNull();
    // A caller's lower cap too.
    expect(launchZoom(shelfIn(VIEWS.desktop), VIEWS.desktop, 1.1)).toBeNull();
  });

  it('no zoom when its place isn’t wholly in view (the page scrolled) or the box is empty or broken', () => {
    const view = VIEWS['tablet portrait'];
    expect(launchZoom({ ...shelfIn(view), top: -10 }, view)).toBeNull();
    expect(launchZoom({ ...shelfIn(view), top: view.height - 20 }, view)).toBeNull();
    expect(launchZoom({ left: 0, top: 0, width: 0, height: 96 }, view)).toBeNull();
    expect(launchZoom({ left: Number.NaN, top: 0, width: 240, height: 96 }, view)).toBeNull();
  });

  it('its start is one transform: translate, then scale (no separate translate / scale properties)', () => {
    expect(launchZoomTransform({ scale: 3, dx: -12.5, dy: 300 })).toBe('translate(-12.5px, 300px) scale(3)');
  });
});

describe('launchBookColours: real colours later, tokens for now', () => {
  it('with nothing given, every book takes a palette token, all eight used, no two neighbours alike', () => {
    const colours = launchBookColours();
    expect(colours).toHaveLength(LAUNCH_BOOKS);
    expect(colours.every((c) => /^var\(--launch-book-[1-8]\)$/.test(c))).toBe(true);
    expect(new Set(colours).size).toBe(LAUNCH_PALETTE_SIZE);
    for (let i = 1; i < colours.length; i++) expect(colours[i]).not.toBe(colours[i - 1]);
  });

  it('given colours come first (valid hex only), the palette fills the rest', () => {
    const colours = launchBookColours(['#AA3311', 'red', '#123', '#00ff00']);
    expect(colours[0]).toBe('#aa3311');
    expect(colours[1]).toBe('#00ff00');
    expect(colours[2]).toBe(launchBookToken(fallbackEntry(2)));
    expect(launchBookColours(['#aa3311'], 3)).toHaveLength(3);
    expect(launchBookColours(Array(30).fill('#abcdef'))).toHaveLength(LAUNCH_BOOKS);
  });
});
