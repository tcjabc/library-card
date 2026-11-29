import { describe, expect, it } from 'vitest';
import { SWALLOW_MS, swallowNextClick, type ClickTarget } from '../launchSkip';

// 1.28.0: the tap that skips the launch intro doesn't also press what's underneath.

type Listener = (event: Event) => void;

function fakeTarget() {
  const listeners = new Map<string, Set<Listener>>();
  const target: ClickTarget & { fire(type: string): { prevented: boolean; stopped: boolean }; count(): number } = {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    fire(type) {
      const state = { prevented: false, stopped: false };
      const event = { preventDefault: () => (state.prevented = true), stopImmediatePropagation: () => (state.stopped = true) } as unknown as Event;
      for (const listener of [...(listeners.get(type) ?? [])]) listener(event);
      return state;
    },
    count: () => [...listeners.values()].reduce((n, set) => n + set.size, 0),
  };
  return target;
}

function fakeTimers() {
  let pending: (() => void) | null = null;
  return {
    set: (fn: () => void) => {
      pending = fn;
      return 1;
    },
    clear: () => {
      pending = null;
    },
    run: () => pending?.(),
  };
}

describe('swallowNextClick', () => {
  it('stops the skipping tap’s click, once, and then listens to nothing', () => {
    const target = fakeTarget();
    const timers = fakeTimers();
    swallowNextClick(target, SWALLOW_MS, timers);
    expect(target.fire('click')).toEqual({ prevented: true, stopped: true });
    expect(target.fire('click')).toEqual({ prevented: false, stopped: false });
    expect(target.count()).toBe(0);
  });

  it('a new tap, a tap that became a scroll, or the time running out ends it: the next click goes through', () => {
    for (const end of ['pointerdown', 'pointercancel', 'timeout'] as const) {
      const target = fakeTarget();
      const timers = fakeTimers();
      swallowNextClick(target, SWALLOW_MS, timers);
      if (end === 'timeout') timers.run();
      else target.fire(end);
      expect(target.fire('click'), end).toEqual({ prevented: false, stopped: false });
      expect(target.count(), end).toBe(0);
    }
  });

  it('gives a slow press time to lift', () => {
    expect(SWALLOW_MS).toBeGreaterThanOrEqual(1000);
  });
});
