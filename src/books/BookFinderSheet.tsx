import type { Book, DataStore } from '../data';
import { ScanSheet } from '../scan/ScanSheet';
import { useBookFinder } from './useBookFinder';

/** Finds one book (useBookFinder) in a scan sheet of its own, over a form. */
export function BookFinderSheet({ store, title, onBook, onClose }: { store: DataStore; title: string; onBook: (book: Book) => void; onClose: () => void }) {
  const finder = useBookFinder(store, onBook);
  return (
    <>
      <ScanSheet title={title} onClose={onClose} camera={finder.camera} hint={finder.hint} footer={finder.footer}>
        {finder.info}
      </ScanSheet>
      {finder.sheet}
    </>
  );
}
