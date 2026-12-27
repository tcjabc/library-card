import { useRef, type ReactNode } from 'react';
import { strings } from '../strings';
import { Sheet } from '../ui/Sheet';
import { useBackClose } from '../ui/useBackClose';
import './scanSheet.css';

interface ScanSheetProps {
  title: string;
  onClose: () => void;
  /**
   * What's in the camera's slot: a scanner; "off" (a result is showing, or another sheet is over
   * this one: the slot stays, the camera is stopped); or null for a step without a camera, which
   * is a plain sheet (the same dialog, so nothing closes and opens again between steps).
   */
  camera: ReactNode;
  /** Where to point the camera: the first line of the info side while scanning. */
  hint?: string | null;
  /** The info side: the heading, the result, other ways in. It scrolls if it must. */
  children?: ReactNode;
  /** The main actions, pinned under the info side: never scrolled out of view. */
  footer?: ReactNode;
}

/**
 * The one sheet every scan happens in (docs/layout.md, "The scan sheet"), apart from a reader's
 * card on the splash. A camera slot and an info side: side by side in LANDSCAPE_BAND, the camera on
 * top elsewhere. The sheet takes the screen's height and the camera a fixed share of it, whatever
 * is in either, so it is the same size while it starts, scans, fails and after a scan.
 *
 * Over a form, mount it beside the form's Sheet, never inside its body: the fields stay as typed.
 * Escape, ✕ or Back closes only the sheet on top; unmounting the scanner stops the camera.
 */
export function ScanSheet({ title, onClose, camera, hint, children, footer }: ScanSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useBackClose(dialog, onClose);

  if (camera === null) {
    return (
      <Sheet title={title} onClose={onClose} dialogRef={dialog} footer={footer}>
        {children}
      </Sheet>
    );
  }
  return (
    <Sheet title={title} onClose={onClose} dialogRef={dialog} className="sheet--scan">
      <div className="scan-sheet__camera">
        {camera === 'off' ? (
          <div className="scan-sheet__off">
            <span className="scan-sheet__off-icon" aria-hidden="true">
              📷
            </span>
            <p>{strings.scanner.off}</p>
          </div>
        ) : (
          camera
        )}
      </div>
      <div className="scan-sheet__side">
        <div className="scan-sheet__info">
          {hint && camera !== 'off' && <p className="scan-sheet__hint">{hint}</p>}
          {children}
        </div>
        {footer && (
          <div className="scan-sheet__footer" data-toast-clear>
            {footer}
          </div>
        )}
      </div>
    </Sheet>
  );
}
