import { strings } from '../strings';
import { BookScanner } from './BookScanner';
import type { ScanFormat } from './Scanner';
import { ScanSheet } from './ScanSheet';

interface ScanOneSheetProps {
  title: string;
  /** "book" wants an ISBN; "sticker" any other barcode (a library's sticker or card). */
  mode: 'book' | 'sticker';
  hint?: string;
  onScan: (value: string, format: ScanFormat) => void;
  onClose: () => void;
}

/**
 * Scans one barcode for a form's field and hands it back: the form underneath keeps what was typed.
 * Mount it beside the form's Sheet (ScanSheet), and unmount it in onScan.
 */
export function ScanOneSheet({ title, mode, hint, onScan, onClose }: ScanOneSheetProps) {
  return (
    <ScanSheet
      title={title}
      onClose={onClose}
      hint={hint ?? (mode === 'sticker' ? strings.scanner.stickerHint : strings.scanner.hint)}
      camera={<BookScanner mode={mode} hint={null} onIsbn={(isbn) => onScan(isbn, 'ean_13')} onSticker={onScan} />}
      footer={
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            {strings.common.cancel}
          </button>
        </div>
      }
    />
  );
}
