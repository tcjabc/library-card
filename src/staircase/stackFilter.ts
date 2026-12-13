/**
 * The Bookstack's filters (pure, unit-tested): whose books (the whole family, or one reader's) and
 * when they were read (all time, one calendar year or one calendar month), applied to the
 * household's stack books (stackItems.ts) before the pile is drawn.
 *
 * A book's time is when its read counted (`countedAt`: when a grown-up confirmed it, or when it was
 * read if it was confirmed then), in the household's time zone: the same rule as the month lines, so a
 * book always sits under the month line of the month it's counted in. "This year" and "this
 * month" come from today's date in that zone, or the pretend date (lib/clock.ts useToday).
 *
 * A view is numbered on its own: its oldest book is 1 (`step`), so the flags, the header count, the
 * sheet's "Book #N" and the screen reader list all count within it. `householdStep` keeps the
 * household's number. Nothing here is stored: the screen starts on the whole family, all time.
 */
import { monthIn, type StackItem } from './stackItems';

/** Whose books: the whole family, or one reader's (their id). */
export type StackWho = 'family' | (string & {});
export const FAMILY: StackWho = 'family';

/** The choice of period in the filter row; stackPeriod turns it into a concrete one. */
export type StackWhen = 'all' | 'year' | 'month';
export const STACK_WHENS: readonly StackWhen[] = ['all', 'year', 'month'];

/** A concrete period: every read, one calendar year, or one calendar month (1 = January). */
export type StackPeriod = { kind: 'all' } | { kind: 'year'; year: number } | { kind: 'month'; year: number; month: number };

/**
 * The period `when` that holds `today` (YYYY-MM-DD in the household's zone: useToday), or the one
 * `back` periods before it (a later compare view steps through years and months). A date that
 * can't be read gives all time.
 */
export function stackPeriod(when: StackWhen, today: string, back = 0): StackPeriod {
  if (when === 'all') return { kind: 'all' };
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(today);
  if (!match) return { kind: 'all' };
  const steps = Math.max(0, Math.floor(back));
  const year = Number(match[1]);
  if (when === 'year') return { kind: 'year', year: year - steps };
  const months = year * 12 + (Number(match[2]) - 1) - steps;
  return { kind: 'month', year: Math.floor(months / 12), month: (months % 12) + 1 };
}

/** Whether a read at `iso` falls in `period`, in time zone `zone`. A time that can't be read is only in "all time". */
export function inPeriod(iso: string, period: StackPeriod, zone: string): boolean {
  if (period.kind === 'all') return true;
  const at = monthIn(iso, zone);
  if (!at) return false;
  return at.year === period.year && (period.kind === 'year' || at.month === period.month);
}

/** A stable name for a view (CanvasStack's `view`): a change of name is another pile, not an update. */
export function viewKey(who: StackWho, period: StackPeriod): string {
  const when = period.kind === 'all' ? 'all' : period.kind === 'year' ? `${period.year}` : `${period.year}-${period.month}`;
  return `${who}|${when}`;
}

/**
 * The household's stack books `all` (oldest first) as one view: `who`'s books read in `period`,
 * oldest first, numbered 1..n (`step`), each keeping `householdStep`. The whole family's all-time
 * view is `all` itself.
 */
export function filterStack(all: readonly StackItem[], who: StackWho, period: StackPeriod, zone: string): readonly StackItem[] {
  if (who === FAMILY && period.kind === 'all') return all;
  const out: StackItem[] = [];
  for (const item of all) {
    if (who !== FAMILY && item.readerId !== who) continue;
    if (!inPeriod(item.countedAt, period, zone)) continue;
    out.push({ ...item, step: out.length + 1 });
  }
  return out;
}

/**
 * The two counts the screen keeps apart. `seen` is the whole household's pile, whatever the view:
 * "since your last visit" (stackSeen.ts) is always about it, so leaving on a filtered view never
 * stores a filtered count. `shown` is the view's, for the header and the pile's label.
 */
export function stackCounts(all: readonly StackItem[], view: readonly StackItem[]): { seen: number; shown: number } {
  return { seen: all.length, shown: view.length };
}
