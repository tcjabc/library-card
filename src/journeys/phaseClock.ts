/**
 * A phase's time (ms), counted only while it runs: hiding the app pauses the finish, and it carries on
 * where it was. Pure (the clock and timers are passed in), so it's unit-tested.
 */
export interface ClockHost {
  now(): number;
  set(callback: () => void, ms: number): number;
  clear(handle: number): void;
}

export interface PhaseClock {
  run(): void;
  pause(): void;
}

/** Calls `onEnd` once after `ms` of running. It starts paused. */
export function phaseClock(host: ClockHost, ms: number, onEnd: () => void): PhaseClock {
  let left = ms;
  let since: number | null = null;
  let handle = 0;
  return {
    run() {
      if (since !== null || left < 0) return;
      since = host.now();
      handle = host.set(() => {
        since = null;
        left = -1;
        onEnd();
      }, left);
    },
    pause() {
      if (since === null) return;
      host.clear(handle);
      left = Math.max(0, left - (host.now() - since));
      since = null;
    },
  };
}

export const browserClock = (): ClockHost => ({
  now: () => performance.now(),
  set: (callback, ms) => window.setTimeout(callback, ms),
  clear: (handle) => window.clearTimeout(handle),
});
