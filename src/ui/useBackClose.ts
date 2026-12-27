import { useEffect, useRef, type RefObject } from 'react';
import { focusBackStep } from '../books/bookFocus';
import { topModal } from './topLayer';

/** Marks the history entry a dialog keeps while open (with a number, so a second one's is its own). */
const HISTORY_KEY = 'bookFocus';
let lastEntry = 0;

/**
 * Back (the browser's, or a phone's Back gesture) closes this dialog instead of leaving the screen
 * under it. It keeps a history entry while mounted. Only the topmost dialog closes: with another
 * one open over it, that one gets a `cancel` (as for Escape) and the entry is put back
 * (focusBackStep). The book focus view (BookFocus) and the scan sheet (ScanSheet) use it.
 */
export function useBackClose(dialog: RefObject<HTMLDialogElement | null>, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  /** The history entry: its number, and a pending step back when it is being left (React's StrictMode remounts). */
  const entry = useRef<{ id: number; leaving?: ReturnType<typeof setTimeout> } | null>(null);
  const closedByBack = useRef(false);

  useEffect(() => {
    if (entry.current?.leaving !== undefined) {
      // Remounted straight away (StrictMode): the entry is still there.
      clearTimeout(entry.current.leaving);
      entry.current.leaving = undefined;
    } else {
      lastEntry += 1;
      entry.current = { id: lastEntry };
      window.history.pushState({ ...(window.history.state ?? {}), [HISTORY_KEY]: lastEntry }, '');
    }
    const own = entry.current;
    const onPop = () => {
      const step = focusBackStep(window.history.state?.[HISTORY_KEY] === own.id, topModal() === dialog.current);
      if (step === 'close-top') {
        window.history.pushState({ ...(window.history.state ?? {}), [HISTORY_KEY]: own.id }, '');
        // Sheet closes on its dialog's cancel event, as for Escape.
        topModal()?.dispatchEvent(new Event('cancel', { cancelable: true }));
      } else if (step === 'close') {
        closedByBack.current = true;
        onCloseRef.current();
      }
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (closedByBack.current) {
        entry.current = null;
        return;
      }
      // Closed some other way: leave the entry (unless the app moved on to another page meanwhile).
      own.leaving = setTimeout(() => {
        entry.current = null;
        if (window.history.state?.[HISTORY_KEY] === own.id) window.history.back();
      }, 0);
    };
  }, [dialog]);
}
