import { useCallback, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SpineShelf, type SpineShelfBook } from '../../books/shelf/SpineShelf';
import { readPalette, spinePaintOf } from '../../books/shelf/spinePaint';
import { SPINE_ROOM_QUERY } from '../../books/shelf/spineLayout';
import { useBookDetails } from '../../books/useBookDetails';
import { useDataQuery, type DataStore, type Reader } from '../../data';
import { useToday } from '../../lib/clock';
import { currentTimeZone } from '../../lib/timezone';
import { href } from '../../router';
import { FAMILY, STACK_WHENS, filterStack, stackPeriod, type StackWhen } from '../../staircase/stackFilter';
import { pagesAtOpening } from '../../staircase/bookShapes';
import { PagesTotal } from '../../staircase/PagesTotal';
import { pagesText, pagesTotal } from '../../staircase/stackPages';
import type { StackItem } from '../../staircase/stackItems';
import { fmt, strings } from '../../strings';
import { BookCover } from '../../ui/BookCover';
import { Icon } from '../../ui/Icon';
import { LANDSCAPE_BAND, useMediaQuery } from '../../ui/layoutBands';
import { Segmented } from '../../ui/Segmented';
import { Sheet } from '../../ui/Sheet';
import { useBackClose } from '../../ui/useBackClose';
import { MyRead } from '../books/MyRead';
import { tabPath } from '../helpers';
import { byMonth, loadMyStack, lying, readDay, type MonthGroup } from './myStack';
import './grownUpStack.css';

const t = strings.grownups.stack;
/** Room for the chosen book beside the row, however tall (grownUpStack.css has the same query). */
const WIDE = '(min-width: 64rem)';

/**
 * Grown-ups > Bookstack (#/grownups/stack, 1.69.0): what a signed-in grown-up has read, by month. On
 * an upright phone the spines lie in a pile, the newest on top, and the one tapped slides out with
 * its cover and date above. Anywhere wider they stand on a line (the spine shelf), with the one in the
 * middle shown beside or above it. The household's pile (#/staircase) counts these reads too.
 */
export default function GrownUpStack({ store, reader }: { store: DataStore; reader: Reader }) {
  const today = useToday();
  const zone = currentTimeZone();
  const standing = useMediaQuery(SPINE_ROOM_QUERY);
  const [when, setWhen] = useState<StackWhen>('all');
  const [details, setDetails] = useState<StackItem | null>(null);
  const query = useCallback((s: DataStore) => loadMyStack(s, reader.id), [reader.id]);
  const { data } = useDataQuery(query, ['read_events', 'books', 'covers']);
  const [drawnPages] = useState(pagesAtOpening);
  const mine = useMemo(() => (data?.items ?? []).map((item) => ({ ...item, drawnPages: drawnPages(item.isbn, item.pages ?? null) })), [data, drawnPages]);
  const period = useMemo(() => stackPeriod(when, today), [when, today]);
  const months = useMemo(() => byMonth(filterStack(mine, FAMILY, period, zone), zone, today, strings.app.locale), [mine, period, zone, today]);
  const pages = useMemo(() => pagesTotal(months.flatMap((m) => m.items)), [months]);
  const count = months.reduce((n, m) => n + m.items.length, 0);
  const [year, month] = today.split('-').map(Number);
  const names: Record<StackWhen, string> = {
    all: strings.staircase.filterAllTime,
    year: String(year),
    month: new Intl.DateTimeFormat(strings.app.locale, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, 15)),
  };

  return (
    <div className={`gu-stack${standing ? ' gu-stack--standing' : ''}`}>
      <header className="gu-stack__bar">
        <a className="btn btn--small gu-stack__back" href={href(tabPath('home'))} aria-label={strings.common.back}>
          <Icon name="back" />
        </a>
        <div className="gu-stack__name">
          <h1>{strings.staircase.title}</h1>
          <p className="small muted"><PagesTotal books={count === 1 ? t.countOne : fmt(t.count, { count: count.toLocaleString(strings.app.locale) })} total={pages} /></p>
        </div>
        <Segmented
          className="gu-stack__when"
          label={strings.staircase.filterWhenLabel}
          value={when}
          onChange={setWhen}
          options={STACK_WHENS.map((value) => ({ value, label: names[value] }))}
        />
        <a className="btn btn--small" href={href('/staircase')}>
          <Icon name="family" /> {t.family}
        </a>
      </header>
      {!data ? (
        <p className="muted">{strings.common.loading}</p>
      ) : count === 0 ? (
        <p className="muted">{data.items.length === 0 ? t.empty : t.emptyPeriod}</p>
      ) : standing ? (
        <Standing key={when} months={months} data={data} zone={zone} onDetails={setDetails} />
      ) : (
        <Pile key={when} months={months} data={data} zone={zone} onDetails={setDetails} />
      )}
      {details && data && <ReadDetails store={store} reader={reader} item={details} all={data.items} authors={data.books.get(details.isbn)?.authors ?? []} zone={zone} onClose={() => setDetails(null)} />}
    </div>
  );
}

type Data = Awaited<ReturnType<typeof loadMyStack>>;

interface ViewProps {
  months: MonthGroup[];
  data: Data;
  zone: string;
  onDetails: (item: StackItem) => void;
}

const finished = (item: StackItem, zone: string) => fmt(t.finished, { date: readDay(item.readAt, zone) });
const again = (item: StackItem) => (item.readNumber > 1 ? fmt(t.nthTime, { nth: ordinal(item.readNumber) }) : null);

function ordinal(n: number): string {
  const kind = new Intl.PluralRules('en', { type: 'ordinal' }).select(n) as keyof typeof t.ordinals;
  return `${n}${t.ordinals[kind] ?? t.ordinals.other}`;
}

function shelfBook(item: StackItem, data: Data, zone: string): SpineShelfBook {
  return {
    key: item.key,
    seed: item.isbn,
    pages: item.drawnPages,
    title: item.title,
    authors: data.books.get(item.isbn)?.authors ?? [],
    coverUrl: item.cover ?? null,
    // Every book here has been read: no tick on each.
    count: 0,
    waiting: false,
    set: null,
    label: [item.title, finished(item, zone), again(item)].filter(Boolean).join(', '),
  };
}

/** Upright phone: spines lying in a pile, the newest on top, the chosen one slid out and shown above. */
function Pile({ months, data, zone, onDetails }: ViewProps) {
  const [palette] = useState(readPalette);
  const all = months.flatMap((m) => m.items);
  const [key, setKey] = useState(all[0]?.key);
  const chosen = all.find((i) => i.key === key) ?? all[0];
  return (
    <>
      <section className="gu-stack__chosen" aria-live="polite">
        <div className="gu-stack__cover">
          <BookCover key={chosen.key} title={chosen.title} coverUrl={chosen.cover ?? null} seed={chosen.isbn} />
        </div>
        <div className="gu-stack__about">
          <h2>{chosen.title}</h2>
          <p className="small muted">{data.books.get(chosen.isbn)?.authors.join(', ')}</p>
          {/* The pages on the date's line: a count that arrives never pushes the pile down. */}
          <p className="small">
            {finished(chosen, zone)}
            {!!chosen.pages && ` · ${pagesText(chosen.pages)}`}
          </p>
          {again(chosen) && <p className="small">{again(chosen)}</p>}
          <button type="button" className="btn btn--small" onClick={() => onDetails(chosen)}>
            {t.details}
          </button>
        </div>
      </section>
      {months.map((m) => (
        <section key={m.key} className="lying" aria-label={m.label}>
          <p className={`lying__month${m.current ? ' lying__month--now' : ''}`} aria-hidden="true">
            <span className="month-stamp">{m.label}</span>
          </p>
          <ul className="lying__books">
            {m.items.map((item) => {
              const book = shelfBook(item, data, zone);
              const { height, length, inset } = lying(item);
              const { fill, ink } = spinePaintOf(book, palette);
              const style = {
                '--lying-height': `${height}px`,
                '--lying-length': `${(length * 100).toFixed(1)}%`,
                '--lying-inset': `${(inset * 100).toFixed(1)}%`,
                backgroundColor: fill,
                color: ink,
              } as CSSProperties;
              return (
                <li key={item.key}>
                  <button type="button" className="lying__book" style={style} aria-pressed={item.key === chosen.key} aria-label={book.label} onClick={() => setKey(item.key)}>
                    <span className="lying__title">{item.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Tablets, and a phone on its side: the spines stand on a line, a month's stamp under its first book. */
function Standing({ months, data, zone, onDetails }: ViewProps) {
  const short = useMediaQuery(LANDSCAPE_BAND);
  const side = useMediaQuery(WIDE) || short;
  const { books, items } = useMemo(() => {
    const items = new Map<string, StackItem>();
    const books = months.flatMap((m) =>
      m.items.map((item, i): SpineShelfBook => {
        items.set(item.key, item);
        return { ...shelfBook(item, data, zone), ...(i === 0 && { stamp: { text: m.label, now: m.current, books: m.items.length } }) };
      }),
    );
    return { books, items };
  }, [months, data, zone]);
  return (
    <SpineShelf
      books={books}
      layout={side ? 'side' : 'top'}
      look="panel"
      angle={null}
      pull="slide"
      falloff={false}
      variation={false}
      label={t.rowLabel}
      focusParts={(book) => {
        const item = items.get(book.key);
        return {
          chips: item && (
            <span className="small">
              {finished(item, zone)}
              {again(item) && ` · ${again(item)}`}
              {!!item.pages && ` · ${pagesText(item.pages)}`}
            </span>
          ),
          actions: item && (
            <button type="button" className="btn" onClick={() => onDetails(item)}>
              {t.details}
            </button>
          ),
        };
      }}
    />
  );
}

/** One book: when it was read, each time, what it's about, and "Read again!". */
function ReadDetails({ store, reader, item, all, authors, zone, onClose }: { store: DataStore; reader: Reader; item: StackItem; all: readonly StackItem[]; authors: string[]; zone: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useBackClose(dialog, onClose);
  const times = all.filter((i) => i.isbn === item.isbn).sort((a, b) => b.readNumber - a.readNumber);
  const { status } = useBookDetails(item.isbn, true);
  const about = status.kind === 'ready' ? (status.details?.description ?? []) : [];
  return (
    <Sheet title={item.title} onClose={onClose} dialogRef={dialog} footer={<div className="row"><MyRead store={store} reader={reader} book={item} /></div>}>
      <div className="gu-details">
        <div className="gu-details__cover">
          <BookCover title={item.title} coverUrl={item.cover ?? null} seed={item.isbn} fit="whole" />
        </div>
        <div className="stack gu-details__body">
          {authors.length > 0 && <p>{fmt(strings.common.byAuthors, { authors: authors.join(', ') })}</p>}
          <ul className="gu-stack__times">
            {times.map((i) => (
              <li key={i.key} className="small">
                {finished(i, zone)}
                {again(i) && ` · ${again(i)}`}
              </li>
            ))}
          </ul>
          {about.map((text, i) => (
            <p key={i} className="small">
              {text}
            </p>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
