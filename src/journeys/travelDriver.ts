import { clamp } from './paperScene';

/**
 * What moves the traveller on a journey screen (docs/journeys.md, "Saved hops"): the page's scroll, or a
 * hop. The browser is passed in, so it's unit-tested. One frame loop, only while something moves; each
 * frame it says one place (and, in a hop, one scroll position).
 */

/** How long a hop takes (ms). */
export const HOP_MS = 700;
/** Gliding back to the last hopped step first takes this long, by how far it is (ms). */
const backMs = (px: number) => clamp(250 + Math.abs(px) * 0.25, 250, 900);
/** How closely it follows the page: the time it takes to close about two thirds of the gap (ms). */
const FOLLOW_MS = 70;
/** The page has stopped scrolling after this long without an event (ms). */
export const SCROLL_IDLE_MS = 140;
/** Close enough to be there (steps), and to need no gliding back (px). */
const THERE = 0.004;
const NEAR_PX = 2;

const ease = (p: number) => p * p * (3 - 2 * p);
const between = (a: number, b: number, p: number) => a + (b - a) * p;

export interface TravelHost {
  frame: (run: (now: number) => void) => number;
  cancelFrame: (id: number) => void;
  later: (run: () => void, ms: number) => number;
  cancelLater: (id: number) => void;
  /** The page's scroll position now, and moving it. */
  scrollTop: () => number;
  scrollTo: (top: number) => void;
  /** Puts the traveller at a point of the journey (3.5: half way from step 3 to 4). */
  place: (at: number) => void;
  /** A hop has landed on this step. */
  landed: (step: number) => void;
}

/** What the page's size says: null until it has been measured. */
export interface TravelPage {
  follows: boolean;
  stepAt: (scroll: number) => number;
  scrollFor: (step: number) => number;
}

interface Move {
  kind: 'back' | 'hop';
  start: number | null;
  ms: number;
  at: [number, number];
  scroll: [number, number];
}

export interface TravelDriver {
  /** The step it's at, or nearest to. */
  readonly step: number;
  /** What the screen knows now: the reader's progress, whether nothing may move, and the page. */
  update: (now: { progress: number; still: boolean; page: TravelPage | null }) => void;
  scrolled: () => void;
  /** One more hop, after any already asked for; more than are waiting are ignored. */
  hop: () => void;
  /** The reader is moving the page: a hop goes on, but no longer takes the page with it. */
  release: () => void;
  stop: () => void;
}

export function travelDriver(host: TravelHost, hopped: number): TravelDriver {
  let progress = hopped;
  let still = false;
  let page: TravelPage | null = null;
  /** The last step hopped to: as far as it goes. */
  let limit = hopped;
  let at = hopped;
  let goal = hopped;
  let asked = 0;
  let move: Move | null = null;
  let held = true;
  let frame = 0;
  let last = 0;
  let idle = 0;

  const put = (to: number) => {
    at = to;
    host.place(to);
  };
  const run = () => {
    if (!frame) frame = host.frame(tick);
  };
  const rest = () => {
    host.cancelFrame(frame);
    host.cancelLater(idle);
    frame = 0;
    last = 0;
    move = null;
    asked = 0;
    goal = limit;
    put(limit);
  };
  const begin = () => {
    const here = host.scrollTop();
    const home = page?.scrollFor(limit) ?? here;
    const back = Math.abs(home - here) > NEAR_PX || Math.abs(at - limit) > THERE;
    host.cancelLater(idle);
    held = true;
    move = back
      ? { kind: 'back', start: null, ms: backMs(home - here), at: [at, limit], scroll: [here, home] }
      : { kind: 'hop', start: null, ms: HOP_MS, at: [limit, limit + 1], scroll: [here, page?.scrollFor(limit + 1) ?? here] };
    run();
  };
  const land = () => {
    limit += 1;
    goal = limit;
    asked = Math.max(0, Math.min(asked - 1, progress - limit));
    move = null;
    put(limit);
    host.landed(limit);
  };
  const tick = (now: number) => {
    frame = 0;
    if (move) {
      move.start ??= now;
      const share = clamp((now - move.start) / move.ms, 0, 1);
      const p = ease(share);
      if (held) host.scrollTo(between(...move.scroll, p));
      if (share < 1) {
        put(between(...move.at, p));
        return run();
      }
      last = 0;
      if (move.kind === 'back') {
        put(limit);
        move = { kind: 'hop', start: now, ms: HOP_MS, at: [limit, limit + 1], scroll: [move.scroll[1], page?.scrollFor(limit + 1) ?? move.scroll[1]] };
        return run();
      }
      land();
      if (asked > 0) begin();
      return;
    }
    const dt = last ? now - last : 1000 / 60;
    last = now;
    const next = at + (goal - at) * (1 - Math.exp(-dt / FOLLOW_MS));
    if (Math.abs(goal - next) < THERE) {
      last = 0;
      put(goal);
    } else {
      put(next);
      run();
    }
  };

  return {
    get step() {
      return Math.round(at);
    },
    update(now) {
      ({ progress, page } = now);
      const stopped = now.still && !still;
      still = now.still;
      // An undone read: it's simply at the step before.
      if (limit > progress) {
        limit = progress;
        return rest();
      }
      // Nothing may move any more: a hop on its way lands at once.
      if (stopped) {
        const hops = Math.min(asked, progress - limit);
        rest();
        for (let i = 0; i < hops; i++) land();
        if (hops && page) host.scrollTo(page.scrollFor(limit));
        return;
      }
      if (move && limit + 1 > progress) return rest();
      put(at);
    },
    scrolled() {
      if (move || still || !page?.follows) return;
      const { stepAt } = page;
      goal = Math.min(limit, stepAt(host.scrollTop()));
      host.cancelLater(idle);
      idle = host.later(() => {
        goal = Math.round(goal);
        run();
      }, SCROLL_IDLE_MS);
      run();
    },
    hop() {
      if (limit + asked >= progress) return;
      asked += 1;
      if (still) {
        land();
        if (page) host.scrollTo(page.scrollFor(limit));
      } else if (!move) begin();
    },
    release() {
      held = false;
    },
    stop() {
      host.cancelFrame(frame);
      host.cancelLater(idle);
      frame = 0;
      move = null;
    },
  };
}
