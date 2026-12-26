import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { dragSpeed } from '../books/bookFocus';
import { strings } from '../strings';
import { focusQuietly, lastInput } from './quietFocus';
import { swipeTravel, swipeWay, TOAST_CLEAR, TOAST_CLEAR_IF_ROOM, toastLift, toastSwipeCloses, type SwipeWay } from './toastPlace';
import { createToastTimer, type ShownToast, type ToastAction, type ToastOptions, type ToastTimer } from './toastTimer';
import { topModal } from './topLayer';
import { documentVisible } from './useDocumentVisible';

export type { ToastAction, ToastOptions };

type ShowToast = (options: ToastOptions) => void;

const ToastContext = createContext<ShowToast>(() => {
  console.warn('[toast] No <ToastProvider> mounted.');
});

/**
 * The live region a toast shows in. A new region is empty for its first frame, so screen readers
 * know it before the toast arrives and read it out.
 */
function ToastRegion({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="toast-region" aria-live="polite" aria-atomic="true">
      {ready ? children : null}
    </div>
  );
}

interface Drag {
  pointer: number;
  x: number;
  y: number;
  way: SwipeWay | null;
  travel: number;
  /** How far it had gone (dragSpeed's `y`), oldest first. */
  samples: { t: number; y: number }[];
}

/**
 * The toast itself: the message, its buttons, ✕. It can be swiped away sideways or down. A press or
 * keyboard focus in it holds its time (toastTimer.ts); both end if it unmounts, as it does when it
 * moves between the page and a dialog under a finger.
 */
function ToastCard({ toast, timer }: { toast: ShownToast; timer: ToastTimer }) {
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** The press became a swipe: the click some browsers still send after it presses nothing. */
  const swiped = useRef(false);
  /** Where the keyboard focus was before it came into the toast. */
  const cameFrom = useRef<HTMLElement | null>(null);

  // Above what it must not cover, in its host (the dialog it's in, or the page).
  useLayoutEffect(() => {
    const el = card.current;
    const region = el?.parentElement;
    if (!el || !region) return;
    const host: ParentNode = el.closest('dialog') ?? document;
    const place = () => {
      region.style.removeProperty('--toast-lift');
      el.classList.remove('toast--scrolls');
      const view = window.visualViewport;
      // Pinch-zoomed in, a smaller visual viewport isn't a keyboard.
      const keyboard = view && Math.abs(view.scale - 1) < 0.01 ? Math.max(0, window.innerHeight - view.height - view.offsetTop) : 0;
      // The region's bottom edge, not the card's box: a swipe or its entrance moves the card.
      const { bottom } = region.getBoundingClientRect();
      const left = region.getBoundingClientRect().left + el.offsetLeft;
      const usual = { left, right: left + el.offsetWidth, top: bottom - el.offsetHeight, bottom };
      // Not one along the top (the grown-ups' tabs on a wide screen, sticky there).
      const clear = [...host.querySelectorAll(`[${TOAST_CLEAR}]`)]
        .filter((e) => getComputedStyle(e).position !== 'sticky')
        .map((e) => {
          const { left: l, right, top, bottom: b } = e.getBoundingClientRect();
          return { left: l, right, top, bottom: b, ifRoom: e.getAttribute(TOAST_CLEAR) === TOAST_CLEAR_IF_ROOM };
        });
      const lift = toastLift(usual, window.innerHeight, clear, keyboard);
      if (lift > 0) region.style.setProperty('--toast-lift', `${lift}px`);
      const body = el.querySelector('.toast__body');
      if (body && body.scrollHeight > body.clientHeight + 1) el.classList.add('toast--scrolls');
    };
    place();
    const sizes = new ResizeObserver(place);
    sizes.observe(el);
    sizes.observe(host instanceof Element ? host : document.documentElement);
    // A footer that comes or goes with a sheet's next step.
    const changes = new MutationObserver(place);
    changes.observe(host instanceof Element ? host : document.body, { subtree: true, childList: true });
    // Measured while its card was still moving in (a celebration's Next): again once it's there.
    host.addEventListener('animationend', place);
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      sizes.disconnect();
      changes.disconnect();
      host.removeEventListener('animationend', place);
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
      region.style.removeProperty('--toast-lift');
    };
  }, []);

  useEffect(() => {
    // On the window: a mouse can let go outside the toast.
    const letGo = () => timer.release('touch');
    window.addEventListener('pointerup', letGo);
    window.addEventListener('pointercancel', letGo);
    return () => {
      window.removeEventListener('pointerup', letGo);
      window.removeEventListener('pointercancel', letGo);
      timer.release('touch');
      timer.release('focus');
    };
  }, [timer]);

  /** The keyboard focus goes back where it was, not to the top of the page. */
  const giveFocusBack = () => {
    if (card.current?.contains(document.activeElement) && cameFrom.current?.isConnected) focusQuietly(cameFrom.current, { preventScroll: true });
  };

  const moveTo = (way: SwipeWay, travel: number) => {
    const el = card.current;
    if (!el) return;
    const x = way === 'left' ? -travel : way === 'right' ? travel : 0;
    el.style.transform = travel > 0 ? `translate(${x}px, ${way === 'down' ? travel : 0}px)` : '';
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    swiped.current = false;
    if (!event.isPrimary || event.button !== 0) return;
    timer.hold('touch');
    card.current?.classList.remove('toast--settling');
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, way: null, travel: 0, samples: [{ t: event.timeStamp, y: 0 }] };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.way) {
      d.way = swipeWay(dx, dy);
      if (!d.way) return;
      swiped.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    d.travel = swipeTravel(d.way, dx, dy);
    d.samples.push({ t: event.timeStamp, y: d.travel });
    if (d.samples.length > 12) d.samples.shift();
    moveTo(d.way, d.travel);
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    if (!d.way) return;
    const { offsetWidth: width, offsetHeight: height } = event.currentTarget;
    if (!cancelled && toastSwipeCloses(d.way, d.travel, dragSpeed(d.samples), { width, height })) {
      giveFocusBack();
      timer.close(toast.id);
      return;
    }
    event.currentTarget.classList.add('toast--settling');
    moveTo(d.way, 0);
  };

  const actions = [toast.action, toast.secondaryAction].filter((action) => action !== undefined);
  return (
    <div
      ref={card}
      className={actions.length > 0 ? 'toast toast--actions' : 'toast'}
      role="status"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      onClickCapture={(event) => {
        if (!swiped.current) return;
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onFocus={(event) => {
        // A tap can leave the focus on a button too: only the keyboard's holds the time.
        if (lastInput() !== 'keyboard') return;
        const from = event.relatedTarget;
        if (from instanceof HTMLElement && !event.currentTarget.contains(from)) cameFrom.current = from;
        timer.hold('focus');
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) timer.release('focus');
      }}
    >
      <div className="toast__body">
        <span className="toast__message">{toast.message}</span>
        {actions.length > 0 && (
          <div className="toast__actions">
            {actions.map((action, i) => (
              <button
                key={i}
                type="button"
                className={i === 0 ? 'btn btn--accent toast__action' : 'btn btn--primary toast__action'}
                onClick={() => {
                  giveFocusBack();
                  timer.run(toast.id, action);
                }}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        className="toast__close"
        aria-label={strings.common.closeMessage}
        onClick={() => {
          giveFocusBack();
          timer.close(toast.id);
        }}
      >
        ✕
      </button>
    </div>
  );
}

/** Where the current toast is: inside an open modal dialog, or on the page (null). */
interface Placement {
  id: number;
  host: Element | null;
}

/**
 * Shows one toast at a time; a new toast replaces the current one. How long it stays is one rule
 * for them all (toastTimer.ts), kept here above every screen and dialog.
 *
 * An open sheet is a modal dialog in the top layer, above anything on the page whatever its
 * z-index, so a toast (and its Undo) for something done in a sheet shows inside the topmost open
 * dialog instead, as confetti does (1.38.1). It follows the dialogs while it shows: when that sheet
 * closes it moves back to the page, and a sheet that opens over it takes it along, with the time it
 * had left.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [timer] = useState(() => createToastTimer());
  const toast = useSyncExternalStore(timer.subscribe, timer.current);
  const [placement, setPlacement] = useState<Placement | null>(null);

  // Nobody can read it on a hidden page (another tab or app, the screen off): its time waits.
  useEffect(() => {
    const follow = () => (documentVisible() ? timer.release('hidden') : timer.hold('hidden'));
    follow();
    document.addEventListener('visibilitychange', follow);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      timer.hold('hidden'); // the provider is going: no timer left behind
    };
  }, [timer]);

  // Placed after the page has changed (a sheet closed by the same tap is gone by then), before it
  // is painted; then watched only while the toast shows.
  useLayoutEffect(() => {
    if (!toast) return;
    const id = toast.id;
    const place = () => {
      const host = topModal();
      setPlacement((current) => (current && current.id === id && current.host === host ? current : { id, host }));
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    return () => observer.disconnect();
  }, [toast]);

  const host = toast && placement?.id === toast.id ? placement.host : undefined;
  const content = toast && <ToastCard key={toast.id} toast={toast} timer={timer} />;

  return (
    <ToastContext.Provider value={timer.show}>
      {children}
      <ToastRegion>{host === null ? content : null}</ToastRegion>
      {host ? createPortal(<ToastRegion>{content}</ToastRegion>, host) : null}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ShowToast {
  return useContext(ToastContext);
}
