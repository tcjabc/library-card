import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { bookPages, useDataQuery, type Book, type Collection, type DataStore, type Library, type Loan, type Reader, type ReadEvent, type ReadSummary } from '../../data';
import { useBookDetails } from '../../books/useBookDetails';
import { useToday } from '../../lib/clock';
import { currentTimeZone, onTimeZoneChange } from '../../lib/timezone';
import { familyPart } from '../../staircase/bookFamily';
import { cssLength } from '../../staircase/canvasHelpers';
import CanvasStack, { type StackDrop } from '../../staircase/CanvasStack';
import { thud, vibrationMs } from '../../staircase/dropMotion';
import { playThud, vibrateLanding } from '../../staircase/dropSound';
import { useStackCovers } from '../../staircase/coverSetting';
import { useStackGap } from '../../staircase/gapSetting';
import { BIGGEST_SHAPED_BOOK, pagesAtOpening } from '../../staircase/bookShapes';
import { useStackShapes } from '../../staircase/shapeSetting';
import { useStackSky } from '../../staircase/skySetting';
import { useStackGround } from '../../staircase/groundSetting';
import { useStackClouds } from '../../staircase/cloudsSetting';
import { useStackForeground } from '../../staircase/foregroundSetting';
import { useStackDecor } from '../../staircase/decorSetting';
import { rememberNeedsFlat, usePileTwist } from '../../staircase/pileShapeSetting';
import { useStackSlow } from '../../staircase/slowSetting';
import { useStackSounds, writeStackSounds } from '../../staircase/soundSetting';
import { SeenTracker, arrival, parseSeen, seenKey, type Arrival, type Seen } from '../../staircase/stackSeen';
import { coversPile, fitState, isExpanded, sheetBook, sheetHeights, sheetStates, sideSheetHeights, type SheetHeights, type SheetState } from '../../staircase/sheetState';
import { compareStacks, stackOrder, viewItems } from '../../staircase/compareStacks';
import { FAMILY, STACK_WHENS, stackCounts, stackPeriod, viewKey, type StackPeriod, type StackWho, type StackWhen } from '../../staircase/stackFilter';
import { PagesTotal } from '../../staircase/PagesTotal';
import { pagesText, pagesTotal } from '../../staircase/stackPages';
import { stackItems, stackListText, stackMarkers, type StackItem } from '../../staircase/stackItems';
import { BIGGEST_BOOK } from '../../staircase/stackModel';
import { eyeLineReach } from '../../staircase/stackProjection';
import StackOverview, { type OverviewStack } from '../../staircase/StackOverview';
import { PERIOD_LEFT_STEP, periodLabel, periodsWithReads, shownPeriod, stepPeriod, type PeriodStep } from '../../staircase/stackPeriods';
import { SwipeTracker, keyStep, sameBookStart, stackAfter, type StackStep, type SwipePoint } from '../../staircase/stackSwipe';
import { fmt, strings } from '../../strings';
import { LANDSCAPE_BAND, useMediaQuery } from '../../ui/layoutBands';
import { focusQuietly } from '../../ui/quietFocus';
import { Icon, PaperIcon } from '../../ui/Icon';
import { TagChoices } from '../../ui/TagChoices';
import { BackToHub } from '../BackToHub';
import { BookDetailsSheet, BookSheetContent } from './BookDetailsSheet';
import './familyStack.css';

/**
 * #/staircase — the Bookstack: every book anyone in the household has read (each reader's first
 * confirmed read of it) is a book on one pile, newest on top. The screen opens on the newest
 * book; scrolling down goes back in time, past a dashed line where each month starts and flags at
 * book numbers 1, 10, 50, 100 and every 100. The bar at the bottom names the book in the middle,
 * and opens into a sheet about it (BookDetailsSheet.tsx): the family's own data first, then the
 * web's details. The sheet lies over the pile, so the pile never changes size. In the landscape
 * band (docs/layout.md) the header, the filters, the stack switcher and the sheet share a rail on
 * the left, and the pile is its own column at full height: the sheet opens inside the rail
 * (sheetState's side mode) and never covers the pile.
 *
 * Two filters above the pile (stackFilter.ts): Family or Mine (the reader's own books), and All
 * time, this Year or this Month. They start on Family, All time on every visit and are never
 * stored. A filtered pile is numbered on its own (flags, the count, the sheet's "Book #N"); "since
 * your last visit" always counts the whole household's pile, whatever the filters show.
 *
 * "All stacks" in the header shows the overview instead of the pile (StackOverview.tsx): every
 * stack side by side for the same All time | Year | Month, the family's, the reader's own ("Me")
 * and everyone else's. Tapping one opens it here (another reader's adds their name to the Family |
 * Mine row). Meanwhile the pile stays mounted but put away (CanvasStack's `away`): no drawing, a
 * drop in progress ends where it is, nothing falls; it is never remounted. Not stored either.
 *
 * A sideways swipe on the pile, ← / → on it, or the ‹ › buttons over it go to the next or previous
 * stack in the overview's order (stackSwipe.ts), opening on the same book number (or the smaller
 * pile's newest book), in the same period. It's another view of the pile, so nothing falls.
 *
 * With Year or Month, the overview steps through the years or months with reads (stackPeriods.ts):
 * the ‹ 2026 › bar in the rail (in the Family | Mine row's place, which the overview hides), a
 * sideways swipe on the overview or ← / → on it. The period it's on carries into the pile when a
 * stack is opened (a chip over the pile names it while it isn't the current one) and through swipes
 * between stacks; choosing All time | Year | Month again returns to the current period.
 *
 * New books since the reader's last visit on this device (stackSeen.ts) fall onto the pile when
 * it opens (dropMotion.ts), with a thud and a tiny vibration unless "Stack sounds" is off (the
 * 🔊 button in the header, or Grown-ups → Settings); with reduced motion they're highlighted.
 *
 * One pile book per CONFIRMED read (1.34.0): re-reads add copies, pending reads wait for a grown-up
 * (stackItems.ts has the order). The hub's "books read together" is the same count
 * (countHouseholdReads); journeys count the same reads since they started (1.50.0). The pile
 * follows new reads as they happen (useDataQuery).
 * Screen readers get the whole pile as a list, newest first. Loaded on its own (App.tsx).
 */

const t = strings.staircase;
const locale = strings.app.locale;

/** The "new books" announcement waits this long after the screen opens, so screen readers hear it (ms). */
const ANNOUNCE_AFTER_MS = 600;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** This reader's stored count on this device (null: their first visit here, or no storage). */
function readSeen(readerId: string): Seen {
  try {
    return parseSeen(storage()?.getItem(seenKey(readerId)) ?? null);
  } catch {
    return null;
  }
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A landing: its thud and vibration (each checks "Stack sounds" and that the page is visible). */
function landed({ mass, impulse }: { mass: number; impulse: number }): void {
  playThud(thud(mass, impulse));
  vibrateLanding(vibrationMs(impulse));
}

/** While the half-open sheet follows the pile, a book is looked up once it has been at the eye line this long (ms). */
const LOOKUP_SETTLE_MS = 350;
/** The bar shows a book's cover once the pile has stayed on it this long (ms). */
const BAR_COVER_MS = 150;

interface StackData {
  readers: Reader[];
  /** Every confirmed read in the household: the pile. */
  events: ReadEvent[];
  /** The read summaries: the sheet's "Read N times" per reader. */
  summaries: ReadSummary[];
  books: Map<string, Book>;
}

async function loadStack(store: DataStore, householdId: string): Promise<StackData> {
  const [readers, events, summaries] = await Promise.all([
    store.listReaders(householdId),
    store.listHouseholdReadEvents(householdId),
    store.listHouseholdReadSummaries(householdId),
  ]);
  const books = await store.getBooks([...new Set(events.map((e) => e.isbn))]);
  return { readers, events, summaries, books: new Map(books.map((b) => [b.isbn, b])) };
}

/** What the book sheet's family part needs besides the pile: loans out now, libraries, collections, the home shelf. */
interface SheetData {
  loans: Loan[];
  libraries: Library[];
  collections: Collection[];
  homeIsbns: Set<string>;
}

async function loadSheetData(store: DataStore, householdId: string): Promise<SheetData> {
  const [loans, libraries, collections, home] = await Promise.all([
    store.listLoans(householdId, { active: true }),
    store.listLibraries(householdId),
    store.listCollections(householdId),
    store.listHomeItems(householdId),
  ]);
  return { loans, libraries, collections, homeIsbns: new Set(home.map((h) => h.isbn)) };
}

export default function FamilyStack({ reader }: { reader: Reader }) {
  const query = useCallback((s: DataStore) => loadStack(s, reader.household_id), [reader.household_id]);
  const { data, loading } = useDataQuery(query, ['readers', 'read_events', 'books']);
  const sheetQuery = useCallback((s: DataStore) => loadSheetData(s, reader.household_id), [reader.household_id]);
  const { data: sheetData } = useDataQuery(sheetQuery, ['loans', 'libraries', 'collections', 'home_items']);
  const zone = useSyncExternalStore(onTimeZoneChange, currentTimeZone, currentTimeZone);
  const today = useToday();
  const covers = useStackCovers();
  const gap = useStackGap();
  const coverShapes = useStackShapes();
  const sky = useStackSky();
  const ground = useStackGround();
  const clouds = useStackClouds();
  const foreground = useStackForeground();
  const decor = useStackDecor();
  const pretendSlow = useStackSlow();
  // A spiral or a flat pile (Settings); a device found too slow goes flat at the next opening, not now.
  const twist = usePileTwist();
  // No canvas on this device: the books as a list on screen instead of the pile.
  const [noCanvas, setNoCanvas] = useState(false);
  const showList = useCallback(() => setNoCanvas(true), []);
  const sounds = useStackSounds();

  const [drawnPages] = useState(pagesAtOpening);
  // The household's whole pile (oldest first), then the view the filters pick from it.
  const all = useMemo(
    () =>
      data
        ? stackItems(
            data.events,
            data.readers,
            (isbn) => data.books.get(isbn)?.title,
            { title: t.stackUntitled, avatar: t.stackNoAvatar },
            (isbn) => data.books.get(isbn)?.cover_url,
            (isbn) => bookPages(data.books.get(isbn)),
          ).map((item) => ({ ...item, drawnPages: drawnPages(item.isbn, item.pages ?? null) }))
        : [],
    [data, drawnPages],
  );
  // Mine needs someone signed in; the route always has a reader, but never show "Mine" without one.
  const canMine = Boolean(reader.id);
  // Whose pile: the family's or one reader's (the reader's own, or another's from the overview).
  const [chosen, setChosen] = useState<StackWho>(FAMILY);
  const [when, setWhen] = useState<StackWhen>('all');
  const who: StackWho = chosen === FAMILY || (chosen === reader.id && !canMine) ? FAMILY : chosen;
  const whoChoice: 'family' | 'mine' | 'other' = who === FAMILY ? 'family' : who === reader.id ? 'mine' : 'other';
  // The period: the current one for WHEN (today in the household's zone, or the pretend date), or a
  // past one stepped to in the overview (carried into the pile); the filter row clears it.
  const [chosenPeriod, setChosenPeriod] = useState<StackPeriod | null>(null);
  const nowPeriod = useMemo(() => stackPeriod(when, today), [when, today]);
  const period = useMemo(() => shownPeriod(chosenPeriod, nowPeriod), [chosenPeriod, nowPeriod]);
  const pastPeriod = period !== nowPeriod;
  const periodText = periodLabel(period, locale);
  const items = useMemo(() => viewItems(all, who, period, zone), [all, who, period, zone]);
  // The overview instead of the pile, and how many times a stack was opened from it: each opening
  // is a view of its own, so the pile opens afresh even on the stack it was showing.
  const [overview, setOverview] = useState(false);
  const [opened, setOpened] = useState(0);
  const view = `${viewKey(who, period)}|${opened}`;
  // A swipe to another stack: the view it opened and the book index it opens on (only for that view;
  // any other change of view opens by the usual rule).
  const [swiped, setSwiped] = useState<{ view: string; at: number | null } | null>(null);
  const openAt = swiped && swiped.view === view ? swiped.at : null;
  const byKey = useMemo(() => new Map(items.map((item) => [item.key, item])), [items]);
  const markers = useMemo(() => stackMarkers(items, zone, { locale, first: t.stackFlagFirst, number: t.stackFlagNumber }), [items, zone]);
  const names = useMemo(() => new Map((data?.readers ?? []).map((r) => [r.id, r.display_name])), [data]);
  // The overview's stacks for the period (worked out only while it shows).
  const stacks = useMemo<OverviewStack[]>(() => {
    if (!overview || !data) return [];
    const count = (n: number) =>
      n === 0 ? t.overviewCountNone : n === 1 ? t.overviewCountOne : fmt(t.overviewCountMany, { count: n.toLocaleString(locale) });
    return compareStacks(all, data.readers, canMine ? reader.id : null, period, zone).map((stack) => {
      const own = names.get(stack.who) ?? t.someone;
      const name = stack.who === FAMILY ? t.overviewFamily : stack.me ? t.overviewMe : own;
      const spoken = stack.me ? fmt(t.overviewMeNamed, { name: own }) : name;
      const avatar = stack.who === FAMILY ? t.overviewFamilyAvatar : (data.readers.find((r) => r.id === stack.who)?.avatar ?? t.stackNoAvatar);
      return { ...stack, name, avatar, label: fmt(t.overviewStack, { name: spoken, count: count(stack.items.length) }) };
    });
  }, [overview, data, all, canMine, reader.id, period, zone, names]);
  // The periods the overview steps through (worked out only while it shows, with a unit to step).
  const periods = useMemo(() => (overview && when !== 'all' ? periodsWithReads(all, when, zone) : []), [overview, when, all, zone]);
  const stepPeriodBy = useCallback(
    (step: PeriodStep) => {
      const next = stepPeriod(period, step, periods, today);
      if (next) setChosenPeriod(next);
    },
    [period, periods, today],
  );
  // The stacks in the overview's order, for swiping between them.
  const order = useMemo(() => stackOrder(data?.readers ?? [], canMine ? reader.id : null), [data, canMine, reader.id]);
  // `count` is the whole household's pile (the seen count, the greeting); `shown` is the view's.
  const { seen: count, shown: shownCount } = stackCounts(all, items);
  const empty = shownCount === 0;

  // Since the last visit: decided once, when the pile first loads (reading only; the count is
  // written in effects). Books that fall start the pile where it was without them.
  const tracker = useMemo(() => new SeenTracker(storage(), reader.id), [reader.id]);
  const [greeted, setGreeted] = useState<{ arrival: Arrival; drop: StackDrop | null } | null>(null);
  if (data && !greeted) {
    const a = arrival(count, readSeen(reader.id), reducedMotion());
    setGreeted({ arrival: a, drop: a.count > 0 ? { id: 1, count: a.count, kind: a.kind === 'drop' ? 'fall' : 'highlight' } : null });
  }
  const total = useRef(count);
  useLayoutEffect(() => {
    total.current = count;
  }, [count]);
  // While the pile is open the document never overscrolls (familyStack.css; :has() needs Chrome 105).
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('family-stack-open');
    return () => root.classList.remove('family-stack-open');
  }, []);
  const [announce, setAnnounce] = useState('');
  useEffect(() => {
    if (!greeted) return;
    // Nothing to drop (first visit, nothing new) or a highlight: the reader has seen the pile now.
    if (greeted.arrival.kind !== 'drop') tracker.record(total.current);
    const n = greeted.arrival.count;
    if (n <= 0) return;
    const timer = window.setTimeout(() => setAnnounce(n === 1 ? t.stackNewOne : fmt(t.stackNewMany, { count: n.toLocaleString(locale) })), ANNOUNCE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [greeted, tracker]);
  // Leaving the screen or hiding the app: the pile as it is now has been seen (so an interrupted
  // drop doesn't replay everything next time).
  const loaded = !!data;
  useEffect(() => {
    if (!loaded) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') tracker.record(total.current);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      tracker.record(total.current);
    };
  }, [loaded, tracker]);
  const onDropEnd = useCallback(() => tracker.record(total.current), [tracker]);

  // The book sheet: collapsed (the bar), half or full. While half open it follows the book at
  // the eye line; full keeps the book it had (the pile is covered and not drawn).
  const [sheet, setSheet] = useState<SheetState>('collapsed');
  // The landscape band: the sheet beside the pile, in the rail (two states, never over the pile).
  const side = useMediaQuery(LANDSCAPE_BAND);
  const sheetNow = useRef<SheetState>('collapsed');
  const [shownKey, setShownKey] = useState<string | null>(null);

  // The bar names the book in the middle. It's written straight into the page (no re-render
  // while scrolling); the latest book is kept so the bar can catch up once mounted.
  const centre = useRef<StackItem | null>(null);
  const barAvatar = useRef<HTMLSpanElement | null>(null);
  const barTitle = useRef<HTMLSpanElement | null>(null);
  const barLine = useRef<HTMLSpanElement | null>(null);
  const barCover = useRef<HTMLImageElement | null>(null);
  const barCoverShown = useRef<string | null>(null);
  const barCoverTimer = useRef(0);
  const paintBar = useCallback(() => {
    const item = centre.current;
    if (barAvatar.current) barAvatar.current.textContent = item?.avatar ?? '';
    if (barTitle.current) barTitle.current.textContent = item?.title ?? '';
    if (barLine.current) {
      const words = item && { step: item.step.toLocaleString(locale), reader: names.get(item.readerId) ?? t.someone };
      barLine.current.textContent = !words ? '' : item.pages ? fmt(t.barLinePages, { ...words, pages: pagesText(item.pages) }) : fmt(t.barLine, words);
    }
    // The cover waits until the pile has stayed on a book for a moment, not for every one going past.
    const image = barCover.current;
    const cover = item?.cover ?? null;
    if (!image || barCoverShown.current === cover) return;
    barCoverShown.current = cover;
    image.hidden = true;
    window.clearTimeout(barCoverTimer.current);
    if (cover)
      barCoverTimer.current = window.setTimeout(() => {
        image.src = cover;
        image.hidden = false;
      }, BAR_COVER_MS);
  }, [names]);
  useEffect(() => () => window.clearTimeout(barCoverTimer.current), []);
  // The book index at the eye line (kept through empty views): the book number a swipe keeps.
  const bookAt = useRef<number | null>(null);
  const onCentre = useCallback(
    (item: StackItem, index: number) => {
      centre.current = item;
      bookAt.current = index;
      paintBar();
      if (isExpanded(sheetNow.current)) setShownKey((held) => sheetBook(sheetNow.current, item.key, held));
    },
    [paintBar],
  );
  useLayoutEffect(paintBar);

  const changeSheet = useCallback((next: SheetState) => {
    if (!isExpanded(sheetNow.current) && isExpanded(next)) setShownKey(centre.current?.key ?? null);
    sheetNow.current = next;
    setSheet(next);
  }, []);

  // The overview: the sheet closes as it opens (it isn't shown over the overview).
  const showOverview = useCallback(() => {
    changeSheet('collapsed');
    setOverview(true);
  }, [changeSheet]);
  // A stack tapped: its pile, opened afresh in the same period, with the keyboard focus on it.
  const focusPile = useRef(false);
  const openStack = useCallback((next: StackWho) => {
    setChosen(next);
    setSwiped(null);
    setOpened((n) => n + 1);
    setOverview(false);
    focusPile.current = true;
  }, []);

  // The stack `step` away in the overview's order (none past either end): same period, same book
  // number (or the smaller pile's newest book), by the view-change path, so nothing falls.
  const stepTo = useCallback(
    (step: StackStep) => {
      const next = stackAfter(order, who, step);
      if (next === null) return;
      const at = sameBookStart(bookAt.current, viewItems(all, next, period, zone).length);
      if (at !== null) bookAt.current = at;
      setSwiped({ view: `${viewKey(next, period)}|${opened}`, at });
      setChosen(next);
    },
    [order, who, all, period, zone, opened],
  );
  const swipes = useMemo(() => new SwipeTracker(), []);
  const point = (e: PointerEvent): SwipePoint => ({ id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, primary: e.isPrimary });
  const swipeable = !overview && !coversPile(sheet, side) && order.length > 1;
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // Not from the buttons over the pile, the empty message's card or anything but the pile itself.
    const target = e.target instanceof Element ? e.target : null;
    swipes.start(point(e), !swipeable || !!target?.closest('button, a, input, .stack-overview'));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const step = swipes.end(point(e));
    if (step && swipeable) stepTo(step);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!swipeable || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = keyStep(e.key);
    if (!step) return;
    e.preventDefault();
    stepTo(step);
  };

  // A view with no books: no book at the eye line, and the sheet closes (it isn't shown then).
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (wasEmpty !== empty) {
    setWasEmpty(empty);
    if (empty) setSheet('collapsed');
  }
  // A turn into the band with the sheet full: it stays open, as half (the history entry stays).
  if (fitState(sheet, side) !== sheet) setSheet(fitState(sheet, side));
  useLayoutEffect(() => {
    sheetNow.current = sheet;
  }, [sheet]);
  useLayoutEffect(() => {
    if (empty) centre.current = null;
  }, [empty]);

  const expanded = isExpanded(sheet);
  const shown = expanded && shownKey ? (byKey.get(shownKey) ?? null) : null;

  // The web lookup waits until the half-open sheet has stayed on a book for a moment (not for
  // every book scrolling past); the first book it opens on is looked up straight away.
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const openedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!expanded) {
      openedOn.current = null;
      return;
    }
    const key = shown?.key ?? null;
    const first = openedOn.current === null;
    if (first) openedOn.current = key;
    const timer = window.setTimeout(() => setSettledKey(key), first ? 0 : LOOKUP_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [expanded, shown?.key]);
  const { status, retry } = useBookDetails(shown?.isbn ?? null, expanded && !!shown && settledKey === shown.key);

  const family = useMemo(
    () =>
      shown && data
        ? familyPart({
            item: shown,
            summaries: data.summaries,
            readers: data.readers,
            loans: sheetData?.loans ?? [],
            libraries: sheetData?.libraries ?? [],
            homeIsbns: sheetData?.homeIsbns ?? new Set(),
            book: data.books.get(shown.isbn),
            collections: sheetData?.collections ?? [],
            someone: { name: t.someone, avatar: t.stackNoAvatar },
          })
        : null,
    [shown, data, sheetData],
  );

  // How tall the sheet is in each state, from the page, the pile and the bar's place. The half
  // state stops just below the book at the eye line.
  const page = useRef<HTMLElement | null>(null);
  const dock = useRef<HTMLDivElement | null>(null);
  const rail = useRef<HTMLDivElement | null>(null);
  const railBody = useRef<HTMLDivElement | null>(null);
  const header = useRef<HTMLElement | null>(null);
  const around = useRef<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [heights, setHeights] = useState<SheetHeights | null>(null);
  useLayoutEffect(() => {
    const p = page.current;
    const d = dock.current;
    const r = rail.current;
    const body = railBody.current;
    const h = header.current;
    if (!p || !d || !r || !body || !h || !scroller) return;
    const measure = () => {
      const css = getComputedStyle(document.documentElement);
      const rem = parseFloat(css.fontSize) || 16;
      const length = (name: string) => cssLength(css.getPropertyValue(name), rem) || 0;
      const pageTop = p.getBoundingClientRect().top;
      // The bar's place (with the bottom safe area); its token if the dock isn't laid out.
      const bar = d.offsetHeight || length('--stack-bar-height');
      const minHalf = length('--stack-sheet-min-half');
      // The pile runs under the header, so its eye line is measured from the header's foot.
      const under = r.getBoundingClientRect().bottom - pageTop;
      const eye = scroller.getBoundingClientRect().top - pageTop + scroller.clientHeight / 2;
      p.style.setProperty('--family-stack-rail-foot', `${under}px`);
      const next = side
        ? sideSheetHeights({
            page: p.clientHeight,
            headerBottom: h.getBoundingClientRect().bottom - pageTop,
            // The controls' own height, whatever the rail has scrolled to.
            controlsBottom: r.getBoundingClientRect().top - pageTop + body.offsetHeight,
            bar,
            minHalf,
          })
        : sheetHeights({
            page: p.clientHeight,
            headerBottom: under,
            view: 2 * (eye - under),
            bar,
            reach: eyeLineReach(coverShapes ? BIGGEST_SHAPED_BOOK : BIGGEST_BOOK, length('--space-3')),
            minHalf,
          });
      setHeights((prev) => (prev && prev.collapsed === next.collapsed && prev.half === next.half && prev.full === next.full ? prev : next));
    };
    // A ResizeObserver reports once straight away, then on every resize or turn.
    const resize = new ResizeObserver(measure);
    resize.observe(p);
    resize.observe(scroller);
    resize.observe(d);
    resize.observe(body);
    return () => resize.disconnect();
  }, [scroller, coverShapes, side]);

  useEffect(() => {
    if (overview || !focusPile.current) return;
    focusPile.current = false;
    focusQuietly(scroller, { preventScroll: true });
  }, [overview, scroller]);

  const otherName = whoChoice === 'other' ? (names.get(who) ?? t.someone) : '';
  const otherAvatar = whoChoice === 'other' ? (data?.readers.find((r) => r.id === who)?.avatar ?? '') : '';
  const whose = who === FAMILY ? t.stackWhoFamily : whoChoice === 'mine' ? t.stackWhoMine : fmt(t.stackWhoReader, { name: otherName });
  const during = pastPeriod
    ? fmt(t.stackWhenPeriod, { period: periodText })
    : when === 'year'
      ? t.stackWhenYear
      : when === 'month'
        ? t.stackWhenMonth
        : t.stackWhenAll;
  const label =
    shownCount === 0
      ? fmt(t.stackLabelNone, { who: whose, when: during })
      : fmt(shownCount === 1 ? t.stackLabelOne : t.stackLabel, { who: whose, when: during, count: shownCount.toLocaleString(locale) });
  const totalText =
    shownCount === 0 ? t.stackTotalNone : shownCount === 1 ? t.stackTotalOne : fmt(t.stackTotal, { count: shownCount.toLocaleString(locale) });
  const pages = useMemo(() => pagesTotal(items), [items]);
  const whenLabels: Record<StackWhen, string> = { all: t.filterAllTime, year: t.filterYear, month: t.filterMonth };
  // The stacks' names as the overview has them (Family, Me, a reader's name).
  const stackName = (id: StackWho) => (id === FAMILY ? t.overviewFamily : id === reader.id && canMine ? t.overviewMe : (names.get(id) ?? t.someone));
  const emptyText = whoChoice === 'other' ? fmt(t.stackEmptyReader, { name: otherName }) : t.stackEmpty;
  /** The pile's sky carries on round it: behind the header, the rail and the bar. */
  const paintSky = useCallback((top: string, foot: string) => {
    const el = around.current;
    if (!el) return;
    el.style.setProperty('--sky-top', top);
    el.style.setProperty('--sky-foot', foot);
  }, []);
  // The ‹ › buttons: ← and → as the keys have them (stackSwipe.keyStep), each naming where it goes.
  const switcher = ([keyStep('ArrowLeft'), keyStep('ArrowRight')] as StackStep[]).map((step) => {
    const to = stackAfter(order, who, step);
    const label = to === null ? (step > 0 ? t.stackSwitchNextNone : t.stackSwitchPreviousNone) : fmt(step > 0 ? t.stackSwitchNext : t.stackSwitchPrevious, { name: stackName(to) });
    return { step, to, label };
  });
  const position = order.indexOf(who);
  // The overview's ‹ › period buttons: ‹ does what a swipe to the right does, › a swipe to the left.
  const periodButton = (step: PeriodStep) => {
    const to = stepPeriod(period, step, periods, today);
    const newer = step > 0;
    const label = to === null ? (newer ? t.periodNewerNone : t.periodOlderNone) : fmt(newer ? t.periodNewer : t.periodOlder, { period: periodLabel(to, locale) });
    return (
      <button type="button" className="family-stack__step" aria-label={label} disabled={to === null} onClick={() => stepPeriodBy(step)}>
        <PaperIcon name={step === PERIOD_LEFT_STEP ? 'next' : 'back'} />
      </button>
    );
  };
  const switchButton = (i: 0 | 1) => (
    <button
      type="button"
      className="family-stack__step"
      aria-label={switcher[i].label}
      disabled={switcher[i].to === null}
      onClick={() => stepTo(switcher[i].step)}
    >
      <PaperIcon name={i === 0 ? 'back' : 'next'} />
    </button>
  );

  // Which stack this is, with ‹ › to the others: over the pile, or in the rail in the landscape band.
  const switchShown = swipeable && position >= 0;
  const switchGroup = switchShown && (
    <div className="family-stack__switch paper-tag paper-tag--wide" role="group" aria-label={t.stackSwitchLabel}>
      {switchButton(0)}
      <span className="family-stack__switch-text" aria-live="polite">
        {fmt(t.stackSwitchPosition, { name: stackName(who), index: (position + 1).toLocaleString(locale), count: order.length.toLocaleString(locale) })}
      </span>
      {switchButton(1)}
    </div>
  );

  // "All stacks" / "One stack", beside the switcher.
  const modeButton = data && (
    <button
      type="button"
      className="paper-tag paper-tag--filter family-stack__mode"
      aria-label={overview ? t.overviewCloseLabel : t.overviewOpenLabel}
      onClick={overview ? () => setOverview(false) : showOverview}
    >
      {overview ? t.overviewClose : t.overviewOpen}
    </button>
  );
  const stacksRow = (
    <div className={side ? 'family-stack__stacks family-stack__stacks--rail' : 'family-stack__stacks'}>
      {switchGroup}
      {modeButton}
    </div>
  );

  // Every book in the view as text, newest first: for screen readers beside the pile, or on screen without a canvas.
  const bookList = (
    <ol className={noCanvas ? 'family-stack__list' : 'visually-hidden'} aria-label={t.stackListLabel} hidden={overview}>
      {[...items].reverse().map((item) => (
        <li key={item.key}>{stackListText(item, names.get(item.readerId) ?? t.someone, zone, { locale, template: t.stackListItem })}</li>
      ))}
    </ol>
  );

  return (
    <main ref={page} className={overview ? 'page--kid page--wall family-stack family-stack--overview' : 'page--kid page--wall family-stack'}>
      <div ref={around} className="family-stack__sky" aria-hidden="true" />
      <div ref={rail} className="family-stack__rail">
        <div ref={railBody} className="family-stack__rail-body">
          <header ref={header} className="family-stack__header">
            <BackToHub />
            <h1 className="paper-tag paper-tag--large family-stack__title">
              <PaperIcon name="stack" />
              <span className="family-stack__words">
                {t.title}
                {data && !overview && <PagesTotal className="family-stack__total" books={totalText} total={pages} paper />}
              </span>
            </h1>
            <button
              type="button"
              className="paper-disc paper-button family-stack__sound"
              aria-pressed={sounds}
              aria-label={t.stackSounds}
              title={sounds ? t.stackSoundsOnHint : t.stackSoundsOffHint}
              onClick={() => writeStackSounds(!sounds)}
            >
              <PaperIcon name={sounds ? 'sounds' : 'muted'} />
            </button>
          </header>
          {data && (
            <div className="family-stack__filters">
              {canMine && !overview && (
                <TagChoices
                  className={whoChoice === 'other' ? 'family-stack__who family-stack__who--three' : 'family-stack__who'}
                  label={t.filterWhoLabel}
                  options={[
                    { value: 'family', label: t.filterFamily, icon: <Icon name="family" /> },
                    { value: 'mine', label: t.filterMine, icon: reader.avatar || t.filterMineIcon },
                    ...(whoChoice === 'other' ? [{ value: 'other' as const, label: otherName, icon: otherAvatar || t.filterMineIcon }] : []),
                  ]}
                  value={whoChoice}
                  onChange={(next) => {
                    setChosen(next === 'mine' ? reader.id : FAMILY);
                    setSwiped(null);
                  }}
                />
              )}
              <TagChoices
                className="family-stack__when"
                label={t.filterWhenLabel}
                options={STACK_WHENS.map((value) => ({ value, label: whenLabels[value] }))}
                value={when}
                onChange={(next) => {
                  setWhen(next);
                  setChosenPeriod(null);
                  setSwiped(null);
                }}
              />
              {overview && (!side || when !== 'all') && (
                <div className="family-stack__period-row">
                  {when !== 'all' && (
                <div className="family-stack__period paper-tag paper-tag--wide" role="group" aria-label={t.periodBarLabel}>
                  {periodButton(-PERIOD_LEFT_STEP as PeriodStep)}
                  <span className="family-stack__period-text" aria-live="polite">
                    {periodText}
                  </span>
                  {periodButton(PERIOD_LEFT_STEP)}
                </div>
                  )}
                  {!side && modeButton}
                </div>
              )}
            </div>
          )}
          {(side || !overview) && stacksRow}
          {!overview && pastPeriod && <p className="family-stack__period-chip">{periodText}</p>}
        </div>
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>

      {loading || !data ? (
        <p className="muted family-stack__message">{strings.common.loading}</p>
      ) : (
        <>
          <div className="family-stack__stage" onPointerDown={onPointerDown} onPointerMove={(e) => swipes.move(point(e))} onPointerUp={onPointerUp} onPointerCancel={(e) => swipes.cancel({ id: e.pointerId })} onKeyDown={onKeyDown}>
            {noCanvas ? (
              <div ref={setScroller} className="family-stack__books" role="region" aria-label={label} tabIndex={0} hidden={overview || empty}>
                {bookList}
              </div>
            ) : (
              <CanvasStack
                items={items}
                twist={twist}
                view={view}
                viewStart={openAt}
                markers={markers}
                seed={reader.household_id}
                label={label}
                onCentre={onCentre}
                onSky={paintSky}
                onScroller={setScroller}
                paused={coversPile(sheet, side)}
                away={overview}
                covers={covers}
                reportCovers
                coverShapes={coverShapes}
                gap={gap}
                sky={sky}
                ground={ground}
                clouds={clouds}
                foreground={foreground}
                decor={decor}
                pretendSlow={pretendSlow}
                drop={greeted?.drop ?? null}
                liveDrops
                onLanding={landed}
                onDropEnd={onDropEnd}
                onTooSlow={twist === 0 ? undefined : rememberNeedsFlat}
                onNoCanvas={showList}
              />
            )}
            {overview && (
              <StackOverview
                stacks={stacks}
                seed={reader.household_id}
                covers={covers}
                label={fmt(t.overviewLabel, { when: during })}
                onOpen={openStack}
                periodKey={viewKey(FAMILY, period)}
                onStep={when === 'all' ? undefined : stepPeriodBy}
              />
            )}
            {(overview ? stacks[0]?.items.length === 0 : empty) && (
              <div className="family-stack__empty">
                <div className="family-stack__empty-card">
                  <p className="kid-emoji" aria-hidden="true">
                    📚
                  </p>
                  <p className="kid-lead">{overview ? t.stackEmpty : emptyText}</p>
                </div>
              </div>
            )}
          </div>
          <div ref={dock} className="family-stack__dock" aria-hidden="true" />
          {!empty && !overview && !noCanvas && (
            <BookDetailsSheet
              state={sheet}
              heights={heights}
              states={sheetStates(side)}
              onChange={changeSheet}
              barAvatar={barAvatar}
              barCover={barCover}
              barTitle={barTitle}
              barLine={barLine}
              label={fmt(t.sheetLabel, { title: shown?.title ?? '' })}
            >
              {shown && family && (
                <BookSheetContent
                  key={shown.key}
                  item={shown}
                  book={data.books.get(shown.isbn)}
                  family={family}
                  status={status}
                  retry={retry}
                  zone={zone}
                  today={today}
                />
              )}
            </BookDetailsSheet>
          )}
          {!noCanvas && bookList}
        </>
      )}
    </main>
  );
}
