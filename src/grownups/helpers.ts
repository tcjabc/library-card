import type { CalendarDate, Loan, ReadSummary, Timestamp } from '../data';
import { formatCalendarDate, toCalendarDate } from '../lib/dates';
import { foldForSearch as fold, matchesBookSearch } from '../lib/search';
import { dueStatus, type DueStatus } from '../library/due';

/** Small pure helpers for the grown-up area (unit-tested). */

/** The four tabs of the grown-ups' space (1.66.0). */
export const GROWN_UP_TABS = ['home', 'books', 'family', 'settings'] as const;
export type GrownUpTab = (typeof GROWN_UP_TABS)[number];

/** Every page of the space, and the tab it belongs to. */
export const GROWN_UP_PAGES = {
  home: 'home',
  check: 'home',
  stack: 'home',
  books: 'books',
  loans: 'books',
  returned: 'books',
  family: 'family',
  cards: 'family',
  notes: 'family',
  journeys: 'family',
  settings: 'settings',
  household: 'settings',
  pin: 'settings',
  libraries: 'settings',
  sync: 'settings',
  backup: 'settings',
  decor: 'settings',
  device: 'settings',
  about: 'settings',
  reset: 'settings',
} as const satisfies Record<string, GrownUpTab>;
export type GrownUpPage = keyof typeof GROWN_UP_PAGES;

/** The pages of the Settings list, one group each (tabs/SettingsTab.tsx shows them all). */
export type SettingsPage = { [P in GrownUpPage]: (typeof GROWN_UP_PAGES)[P] extends 'settings' ? P : never }[GrownUpPage];

/** Addresses from before the four tabs (1.65.0 and older): where each is now. */
const OLD_PAGES: Record<string, GrownUpPage> = { readers: 'family' };

export const GROWN_UPS_ROOT = '/grownups';

/** "/grownups/loans" -> "loans". Null for the bare root or an unknown page (both go Home). */
export function parseGrownUpsPath(path: string): GrownUpPage | null {
  if (!path.startsWith(`${GROWN_UPS_ROOT}/`)) return null;
  const page = path.slice(GROWN_UPS_ROOT.length + 1).replace(/\/+$/, '');
  if (Object.hasOwn(GROWN_UP_PAGES, page)) return page as GrownUpPage;
  return Object.hasOwn(OLD_PAGES, page) ? OLD_PAGES[page] : null;
}

export function tabPath(tab: GrownUpPage, query?: Record<string, string>): string {
  const search = query ? new URLSearchParams(query).toString() : '';
  return `${GROWN_UPS_ROOT}/${tab}${search ? `?${search}` : ''}`;
}

/** The book search (shared with the kids' screens: src/lib/search.ts). */
export { matchesBookSearch };

/** A title for comparing: case, accents, spaces and punctuation don't count ("The Gruffalo!" = "the gruffalo"). */
export function titleKey(title: string): string {
  return fold(title).replace(/ /g, '');
}

/** The items whose title is the same as `title` (by titleKey). None for a title with no letters or digits. */
export function findSameTitle<T extends { title: string }>(title: string, items: readonly T[]): T[] {
  const key = titleKey(title);
  if (!key) return [];
  return items.filter((item) => titleKey(item.title) === key);
}

const STATUS_ORDER: Record<DueStatus, number> = { overdue: 0, soon: 1, later: 2, none: 3 };

/** Overdue first, then due soon, then later, then no due date; earliest due first within each; then newest borrowed. */
export function sortActiveLoans<T extends Pick<Loan, 'due_date' | 'borrowed_at' | 'id'>>(loans: readonly T[], today: CalendarDate): T[] {
  return [...loans].sort((a, b) => {
    const byStatus = STATUS_ORDER[dueStatus(a.due_date, today)] - STATUS_ORDER[dueStatus(b.due_date, today)];
    if (byStatus) return byStatus;
    const byDue = (a.due_date ?? '').localeCompare(b.due_date ?? '');
    if (byDue) return byDue;
    return b.borrowed_at.localeCompare(a.borrowed_at) || a.id.localeCompare(b.id);
  });
}

/** Most recently returned first. */
export function sortReturnedLoans<T extends Pick<Loan, 'returned_at' | 'id'>>(loans: readonly T[]): T[] {
  return [...loans].sort((a, b) => (b.returned_at ?? '').localeCompare(a.returned_at ?? '') || a.id.localeCompare(b.id));
}

/** Different books read, and reads beyond the first of each. */
export function readStats(summaries: readonly Pick<ReadSummary, 'count'>[]): { booksRead: number; rereads: number } {
  const reads = summaries.reduce((sum, s) => sum + s.count, 0);
  return { booksRead: summaries.length, rereads: reads - summaries.length };
}

/** Splits items into pages of `size` (the last may be shorter). */
export function paginate<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new Error('Page size must be at least 1.');
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages;
}

/** A timestamp as a local calendar date for people, e.g. "3 Mar 2026". */
export function formatTimestampDate(value: Timestamp, locale?: string, now: Date = new Date()): string {
  return formatCalendarDate(toCalendarDate(new Date(value)), locale, now);
}

/** 1536 -> "1.5 KB" */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

/** Keys this app keeps in localStorage / sessionStorage (cleared by "Reset this device"). */
export function isAppStorageKey(key: string): boolean {
  return key.startsWith('library-card:');
}
