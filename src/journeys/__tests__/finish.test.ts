import { beforeEach, describe, expect, it } from 'vitest';
import { FINISH_START, finishStep, finishTimes, isMoving, type FinishEvent, type FinishPhase } from '../finale';
import { askAgain, finishRecord, forgetFinish, hasPlayed, journeyOnScreen, markPlayed, nextFinish, putOff, resetFinishesForTests, startFinish, stopFinish } from '../finishRecord';
import { phaseClock, type ClockHost } from '../phaseClock';

// A paper journey's finish (docs/journeys.md, "The finish"): its phases, its time while the app is
// hidden, and what a device remembers about finishes put off or already played.

const first = { moves: true, canSkip: false };
const again = { moves: true, canSkip: true };
const still = { moves: false, canSkip: false };
const run = (events: FinishEvent[], how: typeof first) => events.reduce((s, e) => finishStep(s, e, how), FINISH_START);
const at = (phase: FinishPhase) => ({ phase, scene: true });
const PHASES: FinishPhase[] = ['waiting', 'pan', 'payoff', 'zoom', 'stars', 'still-finish', 'still-stars', 'party'];

describe('the phases', () => {
  it('go from the pan to the medal, each when the one before is up', () => {
    const seen: FinishPhase[] = [];
    let s = finishStep(FINISH_START, 'start', first);
    while (isMoving(s.phase)) {
      seen.push(s.phase);
      s = finishStep(s, 'end', first);
    }
    expect(seen).toEqual(['pan', 'payoff', 'zoom', 'stars']);
    expect(s).toEqual(at('party'));
  });

  it('take 9.6 s at 5 books and fewer, 10.8 s at 15, 12.6 s at 30', () => {
    const total = (steps: number) => Object.values(finishTimes(steps)).reduce((a, b) => a + b, 0);
    expect([3, 4, 5, 15, 30].map(total)).toEqual([9600, 9600, 9600, 10800, 12600]);
  });

  it('can’t be skipped the first time, and can at any moment once played', () => {
    for (const phase of PHASES) {
      expect(finishStep(at(phase), 'skip', first)).toEqual(at(phase));
      expect(finishStep(at(phase), 'skip', again).phase).toBe('party');
    }
    expect(finishStep(FINISH_START, 'skip', again).scene).toBe(false);
  });

  it('without motion are two still pictures, each waiting for Next', () => {
    expect(run(['start'], still)).toEqual(at('still-finish'));
    expect(run(['start', 'end', 'slow'], still)).toEqual(at('still-finish'));
    expect(run(['start', 'next'], still)).toEqual(at('still-stars'));
    expect(run(['start', 'next', 'next'], still)).toEqual(at('party'));
  });

  it('go to those stills when frames are too slow, never straight to the medal', () => {
    const slow = (phase: FinishPhase) => finishStep(at(phase), 'slow', first).phase;
    expect(['pan', 'payoff', 'zoom', 'stars'].map((p) => slow(p as FinishPhase))).toEqual(['still-finish', 'still-finish', 'still-stars', 'still-stars']);
    expect(['waiting', 'still-finish', 'still-stars', 'party'].map((p) => slow(p as FinishPhase))).toEqual(['waiting', 'still-finish', 'still-stars', 'party']);
  });

  it('with late or missing pictures give the plain celebration, but a late failure doesn’t cut a finish short', () => {
    expect(run(['art-timeout'], first)).toEqual({ phase: 'party', scene: false });
    expect(run(['art-timeout', 'start'], first)).toEqual({ phase: 'party', scene: false });
    expect(run(['start', 'art-timeout'], first)).toEqual(at('pan'));
  });

  it('only take Next on a still picture, and nothing after the medal', () => {
    for (const phase of ['waiting', 'pan', 'payoff', 'zoom', 'stars'] as const) expect(finishStep(at(phase), 'next', first)).toEqual(at(phase));
    for (const event of ['start', 'art-timeout', 'end', 'next', 'slow', 'skip'] as const) expect(finishStep(at('party'), event, again)).toEqual(at('party'));
  });
});

describe('a phase’s time', () => {
  function clock() {
    let now = 0;
    let due: { at: number; run: () => void } | null = null;
    const host: ClockHost = {
      now: () => now,
      set: (callback, ms) => {
        due = { at: now + ms, run: callback };
        return 1;
      },
      clear: () => (due = null),
    };
    const pass = (ms: number) => {
      now += ms;
      if (due && due.at <= now) {
        const { run } = due;
        due = null;
        run();
      }
    };
    return { host, pass };
  }

  it('stops while hidden and carries on where it was', () => {
    const { host, pass } = clock();
    let ends = 0;
    const phase = phaseClock(host, 1000, () => ends++);
    phase.run();
    pass(400);
    phase.pause();
    pass(60_000);
    expect(ends).toBe(0);
    phase.run();
    pass(599);
    expect(ends).toBe(0);
    pass(1);
    expect(ends).toBe(1);
    phase.run();
    pass(5000);
    expect(ends).toBe(1);
  });

  it('counts nothing until it runs, and running or pausing twice changes nothing', () => {
    const { host, pass } = clock();
    let ends = 0;
    const phase = phaseClock(host, 1000, () => ends++);
    phase.pause();
    pass(5000);
    phase.run();
    pass(500);
    phase.run();
    phase.pause();
    phase.pause();
    phase.run();
    pass(500);
    expect(ends).toBe(1);
  });
});

describe('finishes waiting to be seen', () => {
  beforeEach(resetFinishesForTests);
  const old = { id: 'old' };
  const recent = { id: 'recent' };
  const next = (...due: { id: string }[]) => {
    const n = nextFinish(due, finishRecord());
    return n && [n.show, n.finish.id];
  };

  it('ask first, oldest first', () => {
    expect(next()).toBeNull();
    expect(next(old, recent)).toEqual(['ask', 'old']);
    startFinish('old');
    expect(next(old, recent)).toEqual(['finish', 'old']);
    forgetFinish('old');
    expect(next(recent)).toEqual(['ask', 'recent']);
  });

  it('start at once when the journey was finished on its own screen, through the redirect', () => {
    journeyOnScreen('old');
    expect(next(old)).toEqual(['finish', 'old']);
    forgetFinish('old');
    journeyOnScreen('recent');
    expect(next(old, recent)).toEqual(['finish', 'old']); // the older one waiting comes first
    forgetFinish('old');
    expect(next(recent)).toEqual(['finish', 'recent']);
    journeyOnScreen(null);
    expect(next(recent)).toEqual(['ask', 'recent']);
  });

  it('wait after Later, or Back out of the finish, until the next sign-in; a new one asks', () => {
    startFinish('old');
    putOff(['old']);
    expect(next(old)).toBeNull();
    expect(next(old, recent)).toEqual(['ask', 'old']);
    putOff(['old', 'recent']);
    expect(next(old, recent)).toBeNull();
    startFinish('old'); // the hub's tile
    expect(next(old, recent)).toEqual(['finish', 'old']);
    forgetFinish('old');
    expect(next(recent)).toBeNull();
    askAgain();
    expect(next(recent)).toEqual(['ask', 'recent']);
  });

  it('back out of one finished on its own screen too, and stop behind the sign-in screen', () => {
    journeyOnScreen('old');
    putOff(['old']);
    expect(next(old)).toBeNull();
    startFinish('old');
    stopFinish();
    expect(next(old)).toBeNull();
    askAgain();
    expect(next(old)).toEqual(['ask', 'old']);
  });

  it('remember what has played, however it was left, until it is celebrated', () => {
    expect(hasPlayed('old')).toBe(false);
    markPlayed('old');
    putOff(['old']);
    askAgain();
    expect(hasPlayed('old')).toBe(true);
    expect(hasPlayed('recent')).toBe(false);
    forgetFinish('old');
    expect(hasPlayed('old')).toBe(false);
  });
});
