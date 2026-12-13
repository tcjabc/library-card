/**
 * The Bookstack's period stepping (pure, unit-tested): the overview steps back and forth through
 * years or months (the WHEN filter's unit), and the period it's on carries into the 3D view when a
 * stack is opened. FamilyStack.tsx keeps the state; StackOverview.tsx takes the swipes and keys.
 *
 * The periods are the ones with any read in the household (periodsWithReads: every book's first
 * read, in the household's zone, as the filters count them), plus the current one (today in that
 * zone, or the pretend date), which is always there even with no reads. Nothing is ever in the
 * future, and there's no wrapping: past the oldest period with reads or the current one, nothing.
 *
 * Direction: one constant, PERIOD_LEFT_STEP. A swipe to the LEFT, → and the › button go one way;
 * a swipe to the right, ← and ‹ the other. As set, left is newer and right is older (‹ older,
 * › newer), as on a timeline read left to right.
 */
import { SWIPE_LEFT_STEP, type StackStep } from './stackSwipe';
import { stackPeriod, type StackPeriod } from './stackFilter';
import { monthIn, monthLabelParts } from './stackItems';

/** A step through the periods: +1 a newer one, -1 an older one. */
export type PeriodStep = 1 | -1;

/** The unit the overview steps by: the WHEN filter's, when it has one (all time has nothing to step). */
export type PeriodUnit = 'year' | 'month';

/**
 * What a swipe to the LEFT does (the finger moves left), and → and the › button: +1 a newer period.
 * A swipe to the right, ← and ‹ do the opposite. Flip it here to turn every direction round.
 */
export const PERIOD_LEFT_STEP: PeriodStep = 1;

/**
 * The period step for a swipe or key that stackSwipe reads as `step` (swipeStep / keyStep, whose
 * own constant says which way is left): a swipe to the left (→) is PERIOD_LEFT_STEP.
 */
export function periodStepOf(step: StackStep): PeriodStep {
  return step === SWIPE_LEFT_STEP ? PERIOD_LEFT_STEP : (-PERIOD_LEFT_STEP as PeriodStep);
}

/** A period's place in time, for comparing periods of one unit (a year, or year × 12 + month). */
export function periodRank(period: StackPeriod): number {
  if (period.kind === 'all') return 0;
  return period.kind === 'year' ? period.year : period.year * 12 + (period.month - 1);
}

export function samePeriod(a: StackPeriod, b: StackPeriod): boolean {
  return a.kind === b.kind && periodRank(a) === periodRank(b);
}

/**
 * Every year or month (`unit`) with at least one book counted in it (countedAt), in time zone `zone`, oldest
 * first: one pass over the household's stack books, each placed by monthIn as the filters place it.
 * Books whose time can't be read are in no period (only in all time).
 */
export function periodsWithReads(all: readonly { countedAt: string }[], unit: PeriodUnit, zone: string): StackPeriod[] {
  const ranks = new Set<number>();
  for (const item of all) {
    const at = monthIn(item.countedAt, zone);
    if (!at) continue;
    ranks.add(unit === 'year' ? at.year : at.year * 12 + (at.month - 1));
  }
  return [...ranks]
    .sort((a, b) => a - b)
    .map((rank) => (unit === 'year' ? { kind: 'year', year: rank } : { kind: 'month', year: Math.floor(rank / 12), month: (rank % 12) + 1 }));
}

/**
 * The period one `step` from `current` (+1 newer, -1 older) among `periods` (periodsWithReads, same
 * unit) and the current one for `today` (YYYY-MM-DD in the household's zone), skipping periods with
 * no reads; null past either end, or for all time. Never a period after today's.
 */
export function stepPeriod(current: StackPeriod, step: PeriodStep, periods: readonly StackPeriod[], today: string): StackPeriod | null {
  if (current.kind === 'all') return null;
  const now = stackPeriod(current.kind, today);
  if (now.kind !== current.kind) return null;
  const top = periodRank(now);
  const at = periodRank(current);
  let best: StackPeriod | null = null;
  for (const p of [...periods, now]) {
    if (p.kind !== current.kind) continue;
    const rank = periodRank(p);
    if (rank > top) continue;
    if (step > 0 ? rank <= at : rank >= at) continue;
    if (!best || (step > 0 ? rank < periodRank(best) : rank > periodRank(best))) best = p;
  }
  return best;
}

/**
 * The period a view shows: `chosen` (stepped to in the overview, or carried into the 3D view) while
 * it's of the WHEN filter's unit and not after `now` (the current period for that filter); else
 * `now`. Changing the WHEN filter clears `chosen`, so the view returns to the current period.
 */
export function shownPeriod(chosen: StackPeriod | null, now: StackPeriod): StackPeriod {
  if (!chosen || chosen.kind !== now.kind || periodRank(chosen) >= periodRank(now)) return now;
  return chosen;
}

const yearFormats = new Map<string, Intl.DateTimeFormat>();

/** "2026" or "Nov 2026" in the app's language (the month already worked out in the household's zone); "" for all time. */
export function periodLabel(period: StackPeriod, locale: string): string {
  if (period.kind === 'all') return '';
  if (period.kind === 'month') return monthLabelParts(period.year, period.month, locale).map((p) => p.text).join('');
  let format = yearFormats.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric' });
    yearFormats.set(locale, format);
  }
  return format.format(Date.UTC(period.year, 6, 1));
}

/** Where a touch on the overview doesn't swipe: the name pills (and the period bar, if it's ever inside). */
export const OVERVIEW_NO_SWIPE = '.stack-overview__name, .stack-overview__period';

/** Whether a touch starting on `target` is kept from swiping (stackSwipe.SwipeTracker's `blocked`). */
export function swipeBlocked(target: { closest(selector: string): unknown } | null, selector: string = OVERVIEW_NO_SWIPE): boolean {
  return !target || target.closest(selector) !== null;
}
