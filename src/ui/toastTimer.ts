/**
 * Which toast is showing and when it closes, apart from React and the page, so moving the toast
 * between the page and a dialog (Toast.tsx) can't lose or restart its time (1.50.2).
 *
 * One rule for every toast: TOAST_TIMING.plainMs, or actionMs with a button. The time stops while
 * something holds the toast and goes on with what was left once nothing does. A new toast replaces
 * the current one with its full time.
 */

/** The same times as `--duration-toast` and `--duration-toast-action` in theme.css (a test compares them). */
export const TOAST_TIMING = { plainMs: 4000, actionMs: 8000 } as const;

/** What stops the time: a finger (or mouse button) on it, keyboard focus in it, or the page hidden. */
export type ToastHold = 'touch' | 'focus' | 'hidden';

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastOptions {
  message: string;
  /** Optional button, e.g. Undo. Pressing it also closes the toast. */
  action?: ToastAction;
  /** A second button, e.g. "Pick a journey!", shown after `action`. */
  secondaryAction?: ToastAction;
}

export interface ShownToast extends ToastOptions {
  id: number;
}

export function toastDuration(options: ToastOptions): number {
  return options.action || options.secondaryAction ? TOAST_TIMING.actionMs : TOAST_TIMING.plainMs;
}

export interface ToastTimer {
  /** The toast showing now, or null. The same object until it changes. */
  current: () => ShownToast | null;
  subscribe: (listener: () => void) => () => void;
  show: (options: ToastOptions) => void;
  /** Closes this toast only: a late close (its timer, a tap as it was replaced) leaves a newer one alone. Never runs an action. */
  close: (id: number) => void;
  /** A press on one of this toast's buttons: closes it, then does the action (which may show a toast of its own). */
  run: (id: number, action: ToastAction) => void;
  hold: (why: ToastHold) => void;
  release: (why: ToastHold) => void;
}

export function createToastTimer(now: () => number = () => performance.now()): ToastTimer {
  let shown: ShownToast | null = null;
  let lastId = 0;
  let left = 0;
  let startedAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const holds = new Set<ToastHold>();
  const listeners = new Set<() => void>();

  const change = (next: ShownToast | null) => {
    shown = next;
    listeners.forEach((listener) => listener());
  };
  const stop = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    left = Math.max(0, left - (now() - startedAt));
  };
  const go = () => {
    if (!shown || holds.size > 0 || timer !== undefined) return;
    const { id } = shown;
    startedAt = now();
    timer = setTimeout(() => close(id), left);
  };
  const close = (id: number) => {
    if (shown?.id !== id) return;
    stop();
    change(null);
  };

  return {
    current: () => shown,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    show(options) {
      stop();
      // A finger or the focus was on the old toast, not this one. A hidden page still holds it.
      holds.delete('touch');
      holds.delete('focus');
      lastId += 1;
      left = toastDuration(options);
      change({ ...options, id: lastId });
      go();
    },
    close,
    run(id, action) {
      if (shown?.id !== id) return;
      close(id);
      action.onAction();
    },
    hold(why) {
      holds.add(why);
      stop();
    },
    release(why) {
      holds.delete(why);
      go();
    },
  };
}
