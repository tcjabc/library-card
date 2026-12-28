import { bookPages, type Book, type DataStore, type ReadEvent } from '../../data';
import { formatCalendarDate } from '../../lib/dates';
import { calendarDateIn } from '../../lib/timezone';
import { bookThickness } from '../../staircase/bookShapes';
import { monthIn, monthLabelParts, stackItems, type StackItem } from '../../staircase/stackItems';
import { mixedHash } from '../../staircase/stackModel';
import { strings } from '../../strings';

/** What a grown-up's own Bookstack is made of: every confirmed read of theirs, re-reads included. */
export interface MyStack {
  items: StackItem[];
  books: Map<string, Book>;
}

export async function loadMyStack(store: DataStore, readerId: string): Promise<MyStack> {
  const events = (await store.listReadEvents(readerId)).filter((e: ReadEvent) => e.status !== 'pending');
  const books = new Map((await store.getBooks([...new Set(events.map((e) => e.isbn))])).map((b) => [b.isbn, b]));
  const items = stackItems(
    events,
    [],
    (isbn) => books.get(isbn)?.title,
    { title: strings.shelf.thisBook, avatar: '' },
    (isbn) => books.get(isbn)?.cover_url,
    (isbn) => bookPages(books.get(isbn)),
  );
  return { items, books };
}

export interface MonthGroup {
  key: string;
  /** "Dec", or "Dec 2025" for another year than today's. */
  label: string;
  /** This month's: stamped in red. */
  current: boolean;
  items: StackItem[];
}

/** The reads newest first, a group for each month they counted in (the household's zone). One whose date can't be read joins the month before it. */
export function byMonth(items: readonly StackItem[], zone: string, today: string, locale: string): MonthGroup[] {
  const groups: MonthGroup[] = [];
  const [year, month] = today.split('-').map(Number);
  for (const item of [...items].reverse()) {
    const at = monthIn(item.countedAt, zone);
    const key = at ? `${at.year}-${at.month}` : (groups.at(-1)?.key ?? 'unknown');
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      const parts = at ? monthLabelParts(at.year, at.month, locale) : [];
      const label = at && at.year === year ? parts.filter((p) => !p.year && p.text.trim()).map((p) => p.text).join('') : parts.map((p) => p.text).join('');
      group = { key, label, current: at !== null && at.year === year && at.month === month, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** A read's day, in the household's zone: "Sun, 6 Dec". */
export function readDay(iso: string, zone: string): string {
  return formatCalendarDate(calendarDateIn(new Date(iso), zone));
}

/**
 * How a book lies in the pile: its spine's height (px, from its thickness in every Bookstack), length
 * and how far in it lies (shares of the pile's width), the same each time.
 */
export function lying(item: Pick<StackItem, 'key' | 'isbn' | 'drawnPages'>): { height: number; length: number; inset: number } {
  const share = (text: string) => mixedHash(text) / 2 ** 32;
  const length = 0.76 + 0.18 * share(`length|${item.isbn}`);
  return { height: Math.round(bookThickness(item.isbn, item.drawnPages) * 1.42), length, inset: (0.94 - length) * share(`inset|${item.key}`) };
}
