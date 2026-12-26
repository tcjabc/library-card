import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToastTimer, TOAST_TIMING, type ToastTimer } from '../toastTimer';

// 1.50.2: one rule for how long every toast stays, whatever happens to it meanwhile.

const undo = { label: 'Undo', onAction: vi.fn() };
let timer: ToastTimer;
const message = () => timer.current()?.message ?? null;

beforeEach(() => {
  vi.useFakeTimers();
  undo.onAction.mockReset();
  timer = createToastTimer(() => Date.now());
});
afterEach(() => {
  vi.useRealTimers();
});

describe('how long a toast stays', () => {
  it('a plain one closes after 4 s, one with a button (or two) after 8 s', () => {
    timer.show({ message: 'Saved' });
    vi.advanceTimersByTime(TOAST_TIMING.plainMs - 1);
    expect(message()).toBe('Saved');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();

    for (const more of [{ action: undo }, { action: undo, secondaryAction: { label: 'Pick a journey!', onAction: vi.fn() } }]) {
      timer.show({ message: 'Read', ...more });
      vi.advanceTimersByTime(TOAST_TIMING.actionMs - 1);
      expect(message()).toBe('Read');
      vi.advanceTimersByTime(1);
      expect(message()).toBeNull();
    }
    expect(undo.onAction).not.toHaveBeenCalled();
  });

  it('uses the times of the theme tokens', () => {
    const theme = readFileSync(join(process.cwd(), 'src', 'theme.css'), 'utf8');
    const seconds = (token: string) => Number(new RegExp(`${token}: ([\\d.]+)s;`).exec(theme)?.[1]) * 1000;
    expect(seconds('--duration-toast')).toBe(TOAST_TIMING.plainMs);
    expect(seconds('--duration-toast-action')).toBe(TOAST_TIMING.actionMs);
  });
});

describe('holding the time', () => {
  it.each(['touch', 'focus', 'hidden'] as const)('%s stops it, and it goes on with what was left', (why) => {
    timer.show({ message: 'Read', action: undo });
    vi.advanceTimersByTime(5000);
    timer.hold(why);
    vi.advanceTimersByTime(60_000);
    expect(message()).toBe('Read');
    timer.release(why);
    vi.advanceTimersByTime(2999);
    expect(message()).toBe('Read');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();
  });

  it('goes on only when nothing holds it any more, and holding twice counts once', () => {
    timer.show({ message: 'Read', action: undo });
    timer.hold('touch');
    timer.hold('touch');
    timer.hold('focus');
    timer.release('touch');
    vi.advanceTimersByTime(60_000);
    expect(message()).toBe('Read');
    timer.release('focus');
    vi.advanceTimersByTime(TOAST_TIMING.actionMs);
    expect(message()).toBeNull();
  });

  it('a release that held nothing neither restarts nor shortens it', () => {
    timer.show({ message: 'Saved' });
    vi.advanceTimersByTime(3000);
    timer.release('touch');
    timer.release('focus');
    vi.advanceTimersByTime(999);
    expect(message()).toBe('Saved');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();
  });

  it('one shown while the page is hidden waits for it to be seen, then gets its full time', () => {
    timer.hold('hidden');
    timer.show({ message: 'Saved' });
    vi.advanceTimersByTime(60_000);
    timer.release('hidden');
    vi.advanceTimersByTime(TOAST_TIMING.plainMs - 1);
    expect(message()).toBe('Saved');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();
  });
});

describe('a dialog opening or closing under it', () => {
  // The card unmounts in one place and mounts in the other (Toast.tsx): all the timer hears is both holds released.
  const move = () => {
    timer.release('touch');
    timer.release('focus');
  };

  it('keeps the time it had left', () => {
    timer.show({ message: 'Read', action: undo });
    const shown = timer.current();
    vi.advanceTimersByTime(2500);
    move();
    vi.advanceTimersByTime(3000);
    move();
    expect(timer.current()).toBe(shown);
    vi.advanceTimersByTime(2499);
    expect(message()).toBe('Read');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();
  });

  it('under a finger, it goes on by itself: the let-go never comes', () => {
    timer.show({ message: 'Read', action: undo });
    vi.advanceTimersByTime(3000);
    timer.hold('touch');
    vi.advanceTimersByTime(20_000);
    move();
    vi.advanceTimersByTime(4999);
    expect(message()).toBe('Read');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();
  });
});

describe('a new toast replaces the old one', () => {
  it('with its own full time: the old timer never closes it', () => {
    timer.show({ message: 'First' });
    vi.advanceTimersByTime(3900);
    timer.show({ message: 'Second' });
    expect(message()).toBe('Second');
    vi.advanceTimersByTime(TOAST_TIMING.plainMs - 1);
    expect(message()).toBe('Second');
    vi.advanceTimersByTime(1);
    expect(message()).toBeNull();
  });

  it('even while the old one was held: the hold was the old one’s', () => {
    timer.show({ message: 'First' });
    timer.hold('touch');
    timer.hold('focus');
    timer.show({ message: 'Second' });
    vi.advanceTimersByTime(TOAST_TIMING.plainMs);
    expect(message()).toBeNull();
  });

  it('a late close or press meant for the old one leaves the new one alone', () => {
    timer.show({ message: 'First', action: undo });
    const first = timer.current()!.id;
    timer.show({ message: 'Second' });
    timer.close(first);
    timer.run(first, undo);
    expect(message()).toBe('Second');
    expect(undo.onAction).not.toHaveBeenCalled();
  });
});

describe('closing and its buttons', () => {
  it('closing never runs an action, and a second press does nothing', () => {
    timer.show({ message: 'Read', action: undo });
    const { id } = timer.current()!;
    timer.close(id);
    expect(message()).toBeNull();
    timer.run(id, undo);
    expect(undo.onAction).not.toHaveBeenCalled();
  });

  it('a button runs its action once, and a toast the action shows stays', () => {
    const action = { label: 'Undo', onAction: vi.fn(() => timer.show({ message: 'Didn’t save' })) };
    timer.show({ message: 'Read', action });
    const { id } = timer.current()!;
    timer.run(id, action);
    timer.run(id, action);
    expect(action.onAction).toHaveBeenCalledTimes(1);
    expect(message()).toBe('Didn’t save');
  });

  it('tells its subscribers of every change, and only changes', () => {
    const listener = vi.fn();
    const stop = timer.subscribe(listener);
    timer.show({ message: 'Saved' });
    const shown = timer.current();
    timer.hold('touch');
    timer.release('touch');
    expect(timer.current()).toBe(shown);
    vi.advanceTimersByTime(TOAST_TIMING.plainMs);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    timer.show({ message: 'Again' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
