import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DECOR_LEVELS, type Decor } from '../../staircase/drawBudget';
import {
  FINALE_GLIDE_MS,
  FINALE_NEXT_GUARD_MS,
  FINALE_PARTY_AT_MS,
  FINALE_STILL_MS,
  canFinish,
  finaleAfterSlow,
  finalePlan,
  finaleStep,
  initialFinale,
  type FinaleEvent,
  type FinalePlan,
  type FinaleState,
} from '../finale';
import { FINALE_APPROACH_STEPS, finaleFrom, finaleGlide } from '../finaleGlide';
import { JOURNEYS } from '../journeys';
import { MIN_SETTLE_PX, SETTLE_MS, customTravel, layerTravel, isPaper, sceneFor, sceneForJourney } from '../scene';
import { sceneLevel } from '../sceneBudget';

// 1.27.0: the journey finale's rules (src/journeys/finale.ts, docs/journeys.md "Finale").

const plan = (over: Partial<Parameters<typeof finalePlan>[0]> = {}) => finalePlan({ hasScene: true, decor: 'full', reducedMotion: false, ...over });

describe('the finale plan, by Sky decoration, reduced motion, the slow-device cap and the scene', () => {
  it('Full: the glide with ambient loops, the party at FINALE_PARTY_AT_MS, confetti', () => {
    expect(plan()).toEqual({ mode: 'glide', level: 'full', loops: true, partyAtMs: FINALE_PARTY_AT_MS, confetti: true });
  });

  it('Reduced: the glide, no loops', () => {
    expect(plan({ decor: 'reduced' })).toEqual({ mode: 'glide', level: 'reduced', loops: false, partyAtMs: FINALE_PARTY_AT_MS, confetti: true });
  });

  it('None: the still finished picture for FINALE_STILL_MS, then the party with confetti', () => {
    expect(plan({ decor: 'none' })).toEqual({ mode: 'still', level: 'none', loops: false, partyAtMs: FINALE_STILL_MS, confetti: true });
  });

  it('system reduced motion, whatever the setting: the still picture, the party at once, no confetti', () => {
    for (const decor of DECOR_LEVELS) {
      expect(plan({ decor, reducedMotion: true })).toEqual({ mode: 'still', level: 'none', loops: false, partyAtMs: 0, confetti: false });
    }
  });

  it('its level is the journey screen’s (sceneBudget.sceneLevel), for every setting, cap and reduced motion', () => {
    for (const decor of DECOR_LEVELS) {
      for (const cap of DECOR_LEVELS) {
        for (const reducedMotion of [false, true]) expect(plan({ decor, cap, reducedMotion }).level).toBe(sceneLevel(decor, cap, reducedMotion).level);
      }
    }
  });

  it('a cap from a slow device lowers it like the setting would (never raises it)', () => {
    expect(plan({ cap: 'reduced' })).toMatchObject({ mode: 'glide', level: 'reduced', loops: false });
    expect(plan({ cap: 'none' })).toMatchObject({ mode: 'still', level: 'none' });
    expect(plan({ decor: 'reduced', cap: 'full' })).toMatchObject({ level: 'reduced', loops: false });
  });

  it('no scene (or an unknown journey): no finale, straight to the party, confetti as before (none with reduced motion)', () => {
    expect(plan({ hasScene: false })).toMatchObject({ mode: 'skip', partyAtMs: 0, confetti: true });
    expect(plan({ hasScene: false, reducedMotion: true })).toMatchObject({ mode: 'skip', confetti: false });
  });

  it('the timeline: the glide is the journey screen’s settle (1.2 s), the party at 2.4 s, and the token matches', () => {
    expect(FINALE_GLIDE_MS).toBe(SETTLE_MS);
    expect(FINALE_GLIDE_MS).toBe(1200);
    expect(FINALE_PARTY_AT_MS).toBe(2400);
    expect(FINALE_STILL_MS).toBe(1500);
    const css = readFileSync(new URL('../../theme.css', import.meta.url), 'utf8');
    expect(css).toMatch(/--duration-finale-glide:\s*1\.2s;/);
    expect(css).toMatch(/--duration-finale-in:\s*\d+ms;/);
    expect(css).toMatch(/--duration-finale-card:\s*\d+ms;/);
  });
});

describe('the glide: from FINALE_APPROACH_STEPS before the finish to the finish end', () => {
  it('starts 3 steps before the finish, or at the start of a shorter journey', () => {
    expect(FINALE_APPROACH_STEPS).toBe(3);
    expect([finaleFrom(3), finaleFrom(5), finaleFrom(30), finaleFrom(2)]).toEqual([0, 2, 27, 0]);
  });

  // Every theme, at 3, 5 and 30 books (custom lengths take customTravel), both directions.
  for (const journey of JOURNEYS.filter((j) => !isPaper(j))) {
    for (const steps of [3, 5, 30]) {
      it(`${journey.id} at ${steps} books (${journey.direction}): every layer moves, near the most, within its travel, the right way`, () => {
        const config = sceneForJourney({ theme: journey.theme, steps, isCustom: steps !== journey.steps })!;
        expect(config).not.toBeNull();
        if (steps !== journey.steps) expect(config.travel).toBe(customTravel(steps));
        const offsets = finaleGlide(steps, journey.direction, config);
        const near = Math.abs(offsets.near);
        expect(near).toBeGreaterThanOrEqual(MIN_SETTLE_PX - 1e-9);
        expect(near).toBeLessThanOrEqual(layerTravel(config, 'near') + 1e-9);
        expect(Math.abs(offsets.far)).toBeGreaterThan(0);
        expect(Math.abs(offsets.far)).toBeLessThan(Math.abs(offsets.mid));
        expect(Math.abs(offsets.mid)).toBeLessThan(near);
        // Rising: the world starts higher up (negative) and moves down onto the finish; Ocean Deep the other way.
        const sign = journey.direction === 'down' ? 1 : -1;
        for (const offset of Object.values(offsets)) expect(Math.sign(offset)).toBe(sign);
      });
    }
  }

  it('a short glide at any length: about 60–100 px on the near layer', () => {
    for (const journey of JOURNEYS.filter((j) => !isPaper(j))) {
      for (const steps of [3, 5, 12, 20, 30]) {
        const config = sceneForJourney({ theme: journey.theme, steps, isCustom: steps !== journey.steps })!;
        expect(Math.abs(finaleGlide(steps, journey.direction, config).near), `${journey.id} ${steps}`).toBeLessThanOrEqual(110);
      }
    }
  });

  it('every built-in journey has a scene that can glide, or a paper one (paperScene.test.ts)', () => {
    for (const journey of JOURNEYS) expect(isPaper(journey) || sceneFor(journey.theme) !== null, journey.id).toBe(true);
  });
});

describe('the phases: waiting → playing → party, and every way out leads to the party', () => {
  const EVENTS: FinaleEvent[] = ['start', 'art-timeout', 'skip', 'hidden', 'slow', 'end'];
  const run = (p: FinalePlan, events: FinaleEvent[]) => events.reduce<FinaleState>((s, e) => finaleStep(s, e, p), initialFinale(p));

  it('a plan with a scene waits; one without starts at the party with no scene', () => {
    expect(initialFinale(plan())).toEqual({ phase: 'waiting', scene: true });
    expect(initialFinale(plan({ hasScene: false }))).toEqual({ phase: 'party', scene: false });
  });

  it('waiting: nothing but the start (art ready, tab visible), a skip or the art timing out moves it on', () => {
    for (const event of ['hidden', 'slow', 'end'] as const) expect(run(plan(), [event])).toEqual({ phase: 'waiting', scene: true });
    expect(run(plan(), ['start'])).toEqual({ phase: 'playing', scene: true });
    // No art in time, or a tap before it came: today's celebration, without the scene.
    expect(run(plan(), ['art-timeout'])).toEqual({ phase: 'party', scene: false });
    expect(run(plan(), ['skip'])).toEqual({ phase: 'party', scene: false });
  });

  it('playing: a skip, the tab hidden, slow frames to None or the time up all go to the party, scene finished', () => {
    for (const event of ['skip', 'hidden', 'slow', 'end'] as const) expect(run(plan(), ['start', event])).toEqual({ phase: 'party', scene: true });
    // A late art timeout or a second start changes nothing.
    expect(run(plan(), ['start', 'art-timeout', 'start'])).toEqual({ phase: 'playing', scene: true });
  });

  it('reduced motion: the start goes straight to the party over the still finished picture', () => {
    expect(run(plan({ reducedMotion: true }), ['start'])).toEqual({ phase: 'party', scene: true });
  });

  it('None: the still picture plays for its time, then the party', () => {
    expect(run(plan({ decor: 'none' }), ['start'])).toEqual({ phase: 'playing', scene: true });
    expect(run(plan({ decor: 'none' }), ['start', 'end'])).toEqual({ phase: 'party', scene: true });
  });

  it('the party is the end of the line: no event finishes the celebration or leaves the party (only "Next" does, and marks it)', () => {
    for (const p of [plan(), plan({ hasScene: false }), plan({ decor: 'none' }), plan({ reducedMotion: true })]) {
      const party = run(p, ['start', 'end']);
      for (const event of EVENTS) expect(finaleStep(party, event, p)).toBe(party);
      // There is no "done" state at all: marking celebrated lives outside the finale.
      for (const events of [EVENTS, [...EVENTS].reverse(), ['skip', 'skip', 'skip'] as FinaleEvent[]]) {
        expect(['waiting', 'playing', 'party']).toContain(run(p, events).phase);
      }
    }
  });

  it('slow frames during the finale: Reduced only drops the loops; None ends it (no freeze); Full keeps going', () => {
    expect(finaleAfterSlow('reduced')).toBe('loops-off');
    expect(finaleAfterSlow('none')).toBe('end');
    expect(finaleAfterSlow('full')).toBe('keep');
    expect(run(plan(), ['start', 'slow'])).toEqual({ phase: 'party', scene: true });
  });
});

describe('the tap-through guard on "Next"', () => {
  it('nothing finishes before the card is up, or in its first FINALE_NEXT_GUARD_MS', () => {
    expect(FINALE_NEXT_GUARD_MS).toBe(500);
    expect(canFinish(10_000, null)).toBe(false);
    expect(canFinish(1000, 1000)).toBe(false);
    expect(canFinish(1499, 1000)).toBe(false);
    expect(canFinish(1500, 1000)).toBe(true);
    expect(canFinish(9000, 1000)).toBe(true);
  });
});

describe('levels line up with the Sky decoration choices', () => {
  it('every decor level gives a plan', () => {
    for (const decor of DECOR_LEVELS as readonly Decor[]) expect(['glide', 'still']).toContain(plan({ decor }).mode);
  });
});
