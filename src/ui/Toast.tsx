import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { topModal } from './topLayer';

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastOptions {
  message: string;
  /** Optional button, e.g. Undo. Pressing it also dismisses the toast. */
  action?: ToastAction;
  /** A second button, e.g. "Pick a journey!", shown after `action`. */
  secondaryAction?: ToastAction;
  /** Default 3000 ms; 5000 ms with a button, 7000 ms with two. */
  durationMs?: number;
}

function defaultDuration(options: ToastOptions): number {
  const buttons = Number(!!options.action) + Number(!!options.secondaryAction);
  return buttons === 0 ? 3000 : buttons === 1 ? 5000 : 7000;
}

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

/** Where the current toast is: inside an open modal dialog, or on the page (null). */
interface Placement {
  id: number;
  host: Element | null;
}

/**
 * Shows one toast at a time; a new toast replaces the current one.
 *
 * An open sheet is a modal dialog in the top layer, above anything on the page whatever its
 * z-index, so a toast (and its Undo) for something done in a sheet shows inside the topmost open
 * dialog instead, as confetti does (1.38.1). It follows the dialogs while it shows: when that sheet
 * closes it moves back to the page, and a sheet that opens over it takes it along.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const nextId = useRef(0);

  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback<ShowToast>(
    (options) => {
      clearTimeout(timer.current);
      nextId.current += 1;
      setToast({ ...options, id: nextId.current });
      timer.current = setTimeout(dismiss, options.durationMs ?? defaultDuration(options));
    },
    [dismiss],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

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
  const content = toast && (
    <div
      key={toast.id}
      className={toast.action && toast.secondaryAction ? 'toast toast--two-actions' : 'toast'}
      role="status"
    >
      <span className="toast__message">{toast.message}</span>
      {[toast.action, toast.secondaryAction].map(
        (action, i) =>
          action && (
            <button
              key={i}
              type="button"
              className={i === 0 ? 'btn btn--accent toast__action' : 'btn btn--primary toast__action'}
              onClick={() => {
                action.onAction();
                dismiss();
              }}
            >
              {action.label}
            </button>
          ),
      )}
    </div>
  );

  return (
    <ToastContext.Provider value={show}>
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
