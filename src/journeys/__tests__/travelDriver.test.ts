import { describe, expect, it } from 'vitest';
import { HOP_MS, SCROLL_IDLE_MS, travelDriver, type TravelPage } from '../travelDriver';

/** A step every 100 px, step 0 at 1000. */
const PAGE: TravelPage = { follows: true, stepAt: (scroll) => (1000 - scroll) / 100, scrollFor: (step) => 1000 - step * 100 };

/** A pretend browser: frames and timers run as `pass` moves the clock on. */
function browser(hopped: number, progress: number, { still = false, page = PAGE as TravelPage | null } = {}) {
  let now = 0;
  let id = 0;
  const frames = new Map<number, (at: number) => void>();
  const timers = new Map<number, { at: number; run: () => void }>();
  const seen = { at: hopped, scroll: PAGE.scrollFor(hopped), landed: [] as number[], placed: 0, most: 0, scrolls: 0 };
  const driver = travelDriver(
    {
      frame: (run) => (frames.set(++id, run), id),
      cancelFrame: (n) => void frames.delete(n),
      later: (run, ms) => (timers.set(++id, { at: now + ms, run }), id),
      cancelLater: (n) => void timers.delete(n),
      scrollTop: () => seen.scroll,
      scrollTo: (top) => {
        seen.scroll = top;
        seen.scrolls++;
      },
      place: (at) => {
        seen.at = at;
        seen.placed++;
        seen.most = Math.max(seen.most, at);
      },
      landed: (step) => void seen.landed.push(step),
    },
    hopped,
  );
  const update = (next: Partial<{ progress: number; still: boolean; page: TravelPage | null }> = {}) => driver.update((state = { ...state, ...next }));
  let state = { progress, still, page };
  update();
  const pass = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      now += 16;
      for (const [n, timer] of [...timers]) {
        if (timer.at > now) continue;
        timers.delete(n);
        timer.run();
      }
      const due = [...frames];
      frames.clear();
      for (const [, run] of due) run(now);
    }
  };
  const scroll = (to: number) => {
    seen.scroll = to;
    driver.scrolled();
  };
  return { driver, seen, update, pass, scroll, busy: () => frames.size + timers.size };
}

describe('a hop', () => {
  it('is one step, says so only as it lands, and takes the page with it', () => {
    const { driver, seen, pass, busy } = browser(4, 6);
    driver.hop();
    pass(HOP_MS / 2);
    expect(seen.landed).toEqual([]);
    expect(seen.at).toBeGreaterThan(4);
    expect(seen.scroll).toBeLessThan(600);
    pass(HOP_MS);
    expect(seen.landed).toEqual([5]);
    expect(seen.at).toBe(5);
    expect(seen.scroll).toBe(500);
    expect(busy()).toBe(0);
  });

  it('quick taps queue, never past what’s waiting', () => {
    const { driver, seen, pass } = browser(1, 4);
    for (let i = 0; i < 9; i++) driver.hop();
    pass(HOP_MS * 4);
    expect(seen.landed).toEqual([2, 3, 4]);
    driver.hop();
    pass(HOP_MS);
    expect(seen.landed).toHaveLength(3);
  });

  it('a read arriving later can be hopped, after a queue that ran out', () => {
    const { driver, seen, pass, update } = browser(1, 2);
    driver.hop();
    driver.hop();
    pass(HOP_MS * 2);
    update({ progress: 3 });
    driver.hop();
    pass(HOP_MS * 2);
    expect(seen.landed).toEqual([2, 3]);
  });

  it('first glides back to the last hopped step', () => {
    const { driver, seen, pass, scroll } = browser(6, 7);
    scroll(900);
    pass(1000);
    expect(seen.at).toBe(1);
    driver.hop();
    pass(2000);
    expect(seen.landed).toEqual([7]);
    expect(seen.scroll).toBe(300);
  });

  it('leaving half way lands nothing', () => {
    const { driver, seen, pass } = browser(2, 3);
    driver.hop();
    pass(300);
    driver.stop();
    pass(2000);
    expect(seen.landed).toEqual([]);
  });

  it('goes on without the page once the reader moves it', () => {
    const { driver, seen, pass } = browser(2, 3);
    driver.hop();
    pass(200);
    driver.release();
    const { scrolls } = seen;
    pass(HOP_MS);
    expect(seen.scrolls).toBe(scrolls);
    expect(seen.landed).toEqual([3]);
  });

  it('an undone read: a step back with no hop, and one on its way to it stops', () => {
    const { driver, seen, pass, update } = browser(4, 5);
    driver.hop();
    pass(200);
    update({ progress: 4 });
    pass(HOP_MS);
    expect([seen.at, seen.landed]).toEqual([4, []]);
    update({ progress: 2 });
    expect(seen.at).toBe(2);
  });
});

describe('following the page', () => {
  it('goes with it, never past the last hopped step, and settles on a whole one', () => {
    const { seen, pass, scroll, busy } = browser(5, 8);
    scroll(740);
    pass(SCROLL_IDLE_MS - 40);
    expect(seen.at).toBeLessThan(5);
    pass(1000);
    expect(seen.at).toBe(3);
    scroll(0);
    pass(1000);
    expect(seen.at).toBe(5);
    expect(seen.most).toBeLessThanOrEqual(5);
    scroll(1000);
    pass(1000);
    expect(seen.at).toBe(0);
    expect(busy()).toBe(0);
  });

  it('places it once a frame', () => {
    const { seen, pass, scroll } = browser(5, 5);
    const { placed } = seen;
    for (let i = 0; i < 10; i++) {
      scroll(500 + i * 10);
      scroll(505 + i * 10);
      pass(16);
    }
    expect(seen.placed - placed).toBe(10);
  });

  it('not on a page that hardly scrolls', () => {
    const { seen, pass, scroll } = browser(3, 3, { page: { ...PAGE, follows: false } });
    scroll(1000);
    pass(1000);
    expect(seen.at).toBe(3);
  });
});

describe('still (reduced motion, Motion off or slow frames)', () => {
  it('stays at the last hopped step, and hops land at once with the page', () => {
    const { driver, seen, pass, scroll, busy } = browser(3, 5, { still: true });
    scroll(1000);
    pass(500);
    expect(seen.at).toBe(3);
    driver.hop();
    expect([seen.at, seen.scroll, seen.landed]).toEqual([4, 600, [4]]);
    expect(busy()).toBe(0);
  });

  it('turning still in the middle of hops lands the ones asked for, and no more', () => {
    const { driver, seen, pass, update } = browser(1, 6);
    driver.hop();
    driver.hop();
    pass(200);
    update({ still: true });
    expect([seen.at, seen.landed]).toEqual([3, [2, 3]]);
    pass(2000);
    expect(seen.landed).toHaveLength(2);
  });
});
