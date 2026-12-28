import { useRef, useState } from 'react';
import { fmt, strings } from '../strings';
import { Sheet } from '../ui/Sheet';
import { useBackClose } from '../ui/useBackClose';
import { heightText, landmarkText, pagesTotalText, type PagesTotal as Total } from './stackPages';
import './pagesTotal.css';

const t = strings.staircase;

/**
 * "214 books, 6,850 pages" by a Bookstack's name (the children's and the grown-ups'): a button that
 * opens a small card saying how tall that many pages would be (`paper`: the children's, on cut paper). Only the books when no page count is known.
 */
export function PagesTotal({ books, total, className, paper = false }: { books: string; total: Total | null; className?: string; paper?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!total) return <span className={className}>{books}</span>;
  return (
    <>
      <button type="button" className={['pages-total', className].filter(Boolean).join(' ')} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {/* A narrow title breaks between the two, not inside them. */}
        <span>{fmt(t.booksThen, { books })}</span> <span>{pagesTotalText(total)}</span>
      </button>
      {open && <HeightCard total={total} paper={paper} onClose={() => setOpen(false)} />}
    </>
  );
}

function HeightCard({ total, paper, onClose }: { total: Total; paper: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useBackClose(dialog, onClose);
  return (
    <Sheet title={t.heightTitle} onClose={onClose} dialogRef={dialog}>
      <div className="stack pages-card">
        <p>{fmt(t.heightLead, { pages: pagesTotalText(total) })}</p>
        <div className={paper ? 'pages-card__answer paper-tag paper-tag--large' : 'pages-card__answer'}>
          <p className="pages-card__height">{heightText(total.pages)}</p>
          <p className="pages-card__landmark">{landmarkText(total.pages)}</p>
        </div>
        {total.atLeast && <p className="muted small">{t.heightMore}</p>}
      </div>
    </Sheet>
  );
}
