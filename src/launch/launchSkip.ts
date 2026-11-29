/**
 * The tap that skips the launch intro is swallowed (1.28.0, docs/launch.md): while the intro
 * plays, the splash's content is hidden under the large shelf, so a tap there finishes the intro
 * and must not also press whatever is underneath. Only that tap's click is stopped, and only once:
 * the next pointerdown, a pointercancel (the tap turned into a scroll) or `ms` without a click
 * end it. Keys skip the intro too but aren't swallowed.
 */

export interface ClickTarget {
  addEventListener(type: 'click' | 'pointerdown' | 'pointercancel', listener: (event: Event) => void, options: AddEventListenerOptions): void;
  removeEventListener(type: 'click' | 'pointerdown' | 'pointercancel', listener: (event: Event) => void, options: AddEventListenerOptions): void;
}

/** How long after the skipping tap its click may still come (ms): a slow press still lifts in time. */
export const SWALLOW_MS = 1500;

/**
 * Call from the skipping tap's pointerdown (capture phase): stops that tap's click before anything
 * else hears it. Returns the function that stops waiting (also called by itself).
 */
export function swallowNextClick(
  target: ClickTarget,
  ms: number = SWALLOW_MS,
  timers: { set: (fn: () => void, ms: number) => unknown; clear: (handle: unknown) => void } = {
    set: (fn, t) => setTimeout(fn, t),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  },
): () => void {
  const options: AddEventListenerOptions = { capture: true };
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    target.removeEventListener('click', onClick, options);
    target.removeEventListener('pointerdown', stop, options);
    target.removeEventListener('pointercancel', stop, options);
    timers.clear(timer);
  };
  const onClick = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    stop();
  };
  target.addEventListener('click', onClick, options);
  // Added while the skipping pointerdown is being dispatched: it only hears the next one.
  target.addEventListener('pointerdown', stop, options);
  target.addEventListener('pointercancel', stop, options);
  const timer = timers.set(stop, ms);
  return stop;
}
