import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { quietDialogStart } from '../../ui/quietFocus';
import { openModal } from '../../ui/topLayer';
import './journeys.css';

interface CelebrationDialogProps {
  labelledBy: string;
  style?: CSSProperties;
  /** Escape, or the browser closing the dialog by itself (Back on newer Android Chrome). */
  onCancel: () => void;
  onClick?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  className?: string;
  children: ReactNode;
  ref?: RefObject<HTMLDialogElement | null>;
}

/**
 * The full-screen celebration as a modal dialog, so it opens above any sheet that is open (a set
 * sheet stays open while the last book's read is confirmed) and the page behind stays still.
 * Escape is a cancel (onCancel). If the browser closes it by itself (newer Android Chrome's Back
 * can close a modal dialog without a cancel event), it opens again and that counts as a cancel
 * too, so it never sits closed with the page still locked.
 */
export function CelebrationDialog({ labelledBy, style, onCancel, onClick, onKeyDown, className, children, ref }: CelebrationDialogProps) {
  const own = useRef<HTMLDialogElement>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });
  useEffect(() => {
    const dialog = own.current;
    if (!dialog) return;
    if (!dialog.open) {
      openModal(dialog);
      quietDialogStart(dialog);
    }
    const cancel = (event: Event) => {
      event.preventDefault();
      onCancelRef.current();
    };
    const closed = () => {
      // A close left over from before (React's development double run opens it again): nothing to do.
      if (dialog.open || !dialog.isConnected) return;
      openModal(dialog);
      onCancelRef.current();
    };
    dialog.addEventListener('cancel', cancel);
    dialog.addEventListener('close', closed);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.removeEventListener('cancel', cancel);
      dialog.removeEventListener('close', closed);
      if (dialog.open) dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={(el) => {
        own.current = el;
        if (ref) ref.current = el;
      }}
      tabIndex={-1}
      className={`celebration${className ? ` ${className}` : ''}`}
      aria-labelledby={labelledBy}
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {children}
    </dialog>
  );
}
