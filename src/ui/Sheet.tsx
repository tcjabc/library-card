import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { strings } from '../strings';
import { quietDialogStart } from './quietFocus';
import { openModal } from './topLayer';

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /**
   * The sheet's main actions (Save, Cancel…), pinned under the body so they never scroll out of
   * view. A form's submit button here names its form (`form={id}`): Enter in a field still submits.
   */
  footer?: ReactNode;
  /**
   * Two columns in the landscape band: the content's `.sheet__aside` (cover, title, chips) beside
   * its `.sheet__main` (the form), in a wider sheet. One column, as if neither wrapper were there,
   * everywhere else.
   */
  columns?: boolean;
  /** One more class (the scan sheet's). */
  className?: string;
  /** The dialog, for a sheet that keeps a history entry (useBackClose). */
  dialogRef?: RefObject<HTMLDialogElement | null>;
}

/**
 * Modal bottom sheet (centred dialog on wide screens). Mount it to open it,
 * unmount to close. Uses <dialog> for focus trapping and Escape handling.
 * The header (title and ✕) and the footer stay put; only the body scrolls (base.css).
 */
export function Sheet({ title, onClose, children, footer, columns, className, dialogRef }: SheetProps) {
  const own = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? own;
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) {
      openModal(dialog);
      quietDialogStart(dialog);
    }
    const onCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (dialog.open) dialog.close();
    };
  }, [ref]);

  return (
    <dialog
      ref={ref}
      className={['sheet', columns && 'sheet--columns', className].filter(Boolean).join(' ')}
      aria-labelledby={titleId}
      onClick={(event) => {
        // A click on the backdrop lands on the <dialog> element itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="sheet__header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="btn btn--round btn--quiet" aria-label={strings.common.close} onClick={onClose}>
          ✕
        </button>
      </header>
      <div className="sheet__body">{children}</div>
      {footer && <div className="sheet__footer" data-toast-clear>{footer}</div>}
    </dialog>
  );
}
