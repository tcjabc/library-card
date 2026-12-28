import { strings } from '../strings';
import { PaperIcon } from '../ui/Icon';
import type { BookView } from './bookView';

/** Covers / List on My Bookshelf and Library Books (src/books/bookView.ts): one paper disc that shows, and turns to, the other view. */
export function BookViewToggle({ view, onChange }: { view: BookView; onChange: (view: BookView) => void }) {
  const next: BookView = view === 'list' ? 'covers' : 'list';
  return (
    <button
      type="button"
      className="paper-disc paper-button books-bar__view"
      aria-label={next === 'list' ? strings.bookView.showList : strings.bookView.showCovers}
      onClick={() => onChange(next)}
    >
      <PaperIcon name={next} />
    </button>
  );
}
