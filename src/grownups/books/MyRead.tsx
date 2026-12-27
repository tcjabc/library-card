import { useCallback } from 'react';
import { useReadAction } from '../../books/useReadAction';
import { useDataQuery, type Book, type DataStore, type Reader } from '../../data';
import { fmt, strings } from '../../strings';
import { Icon } from '../../ui/Icon';

/** The signed-in grown-up's "I read this!" / "Read again!" for a book, wherever one is shown in their space. */
export function MyRead({ store, reader, book, small = false }: { store: DataStore; reader: Reader; book: Pick<Book, 'isbn' | 'title'>; small?: boolean }) {
  const t = strings.shelf;
  const { read, sheet, pending } = useReadAction(store, reader);
  const query = useCallback((s: DataStore) => s.getReadSummary(reader.id, book.isbn), [reader.id, book.isbn]);
  const { data } = useDataQuery(query, ['read_events']);
  const again = (data?.count ?? 0) > 0;
  return (
    <>
      <button
        type="button"
        className={small ? 'btn btn--small' : 'btn'}
        disabled={pending.has(book.isbn)}
        aria-label={fmt(again ? t.readAgainLabel : t.readLabel, { title: book.title })}
        onClick={(e) => read(book.isbn, book.title, again, e)}
      >
        <Icon name="check" /> {again ? t.readAgain : t.readFirst}
      </button>
      {sheet}
    </>
  );
}
