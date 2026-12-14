import { strings } from '../strings';
import { ViewToggle, type ViewOption } from '../ui/ViewToggle';
import { BOOK_VIEWS, type BookView } from './bookView';

const ICONS: Record<(typeof BOOK_VIEWS)[number], string> = { covers: '▦', list: '☰' };

const OPTIONS: readonly ViewOption<BookView>[] = BOOK_VIEWS.map((view) => ({ view, icon: ICONS[view], label: strings.bookView[view] }));

/** Covers / List on My Bookshelf and Library Books (src/books/bookView.ts). */
export function BookViewToggle({ view, onChange }: { view: BookView; onChange: (view: BookView) => void }) {
  return <ViewToggle view={view} onChange={onChange} options={OPTIONS} />;
}
