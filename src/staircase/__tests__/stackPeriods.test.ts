import { describe, expect, it } from 'vitest';
import { strings } from '../../strings';
import { compareStacks } from '../compareStacks';
import { FAMILY, filterStack, stackPeriod, type StackPeriod } from '../stackFilter';
import { stackItems } from '../stackItems';
import {
  OVERVIEW_NO_SWIPE,
  PERIOD_LEFT_STEP,
  periodLabel,
  periodStepOf,
  periodsWithReads,
  samePeriod,
  shownPeriod,
  stepPeriod,
  swipeBlocked,
} from '../stackPeriods';
import { SWIPE_EDGE, SWIPE_LEFT_STEP, SwipeTracker, keyStep, swipeStep, type SwipePoint } from '../stackSwipe';

// The Bookstack's period stepping (src/staircase/stackPeriods.ts).

const ny = 'America/New_York';
const at = (countedAt: string) => ({ countedAt });
const year = (y: number): StackPeriod => ({ kind: 'year', year: y });
const month = (y: number, m: number): StackPeriod => ({ kind: 'month', year: y, month: m });

// Reads across three years with gaps: Mar 2024; Jan, Feb 2025; Oct, Dec 2026 (none in Nov 2026, nor in 2023).
const reads = [
  at('2024-03-10T15:00:00.000Z'),
  at('2025-01-05T15:00:00.000Z'),
  at('2025-02-20T15:00:00.000Z'),
  at('2025-02-21T15:00:00.000Z'),
  at('2026-10-02T15:00:00.000Z'),
  at('2026-12-01T15:00:00.000Z'),
];

describe('periodsWithReads: the years and months with any read, oldest first', () => {
  it('years and months, each once, in order', () => {
    expect(periodsWithReads(reads, 'year', ny)).toEqual([year(2024), year(2025), year(2026)]);
    expect(periodsWithReads(reads, 'month', ny)).toEqual([month(2024, 3), month(2025, 1), month(2025, 2), month(2026, 10), month(2026, 12)]);
    expect(periodsWithReads([], 'month', ny)).toEqual([]);
  });

  it('in the household’s zone: 31 Dec late evening in New York is still that year', () => {
    const newYear = [at('2026-01-01T04:30:00.000Z')]; // 23:30 on 31 Dec 2025 in New York
    expect(periodsWithReads(newYear, 'year', ny)).toEqual([year(2025)]);
    expect(periodsWithReads(newYear, 'month', ny)).toEqual([month(2025, 12)]);
    expect(periodsWithReads(newYear, 'year', 'UTC')).toEqual([year(2026)]);
    expect(periodsWithReads([at('2026-01-01T05:00:00.000Z')], 'month', ny)).toEqual([month(2026, 1)]); // 00:00 on 1 Jan
  });

  it('across a clock change: the month is the local one on either side of it', () => {
    // US clocks go back on 1 Nov 2026: 23:30 on 31 Oct (EDT) is October, 00:30 on 1 Nov is November.
    expect(periodsWithReads([at('2026-11-01T03:30:00.000Z')], 'month', ny)).toEqual([month(2026, 10)]);
    expect(periodsWithReads([at('2026-11-01T04:30:00.000Z')], 'month', ny)).toEqual([month(2026, 11)]);
    // UK clocks go forward on 29 Mar 2026: 23:30 UTC on 31 Mar is 00:30 BST on 1 April.
    expect(periodsWithReads([at('2026-03-31T23:30:00.000Z')], 'month', 'Europe/London')).toEqual([month(2026, 4)]);
  });

  it('a time that can’t be read is in no period', () => {
    expect(periodsWithReads([at('not a date'), at('2025-02-20T15:00:00.000Z')], 'month', ny)).toEqual([month(2025, 2)]);
  });
});

describe('stepPeriod: back and forth through the periods with reads', () => {
  const months = periodsWithReads(reads, 'month', ny);
  const years = periodsWithReads(reads, 'year', ny);
  const today = '2026-12-07';

  it('older skips the months with no reads; newer comes back the same way', () => {
    expect(stepPeriod(month(2026, 12), -1, months, today)).toEqual(month(2026, 10)); // Nov 2026 skipped
    expect(stepPeriod(month(2026, 10), -1, months, today)).toEqual(month(2025, 2));
    expect(stepPeriod(month(2025, 2), 1, months, today)).toEqual(month(2026, 10));
    expect(stepPeriod(month(2026, 10), 1, months, today)).toEqual(month(2026, 12));
  });

  it('years step by years', () => {
    expect(stepPeriod(year(2026), -1, years, today)).toEqual(year(2025));
    expect(stepPeriod(year(2025), -1, years, today)).toEqual(year(2024));
    expect(stepPeriod(year(2024), 1, years, today)).toEqual(year(2025));
  });

  it('stops at the oldest period with reads and at the current one: no wrapping', () => {
    expect(stepPeriod(month(2024, 3), -1, months, today)).toBeNull();
    expect(stepPeriod(year(2024), -1, years, today)).toBeNull();
    expect(stepPeriod(month(2026, 12), 1, months, today)).toBeNull();
    expect(stepPeriod(year(2026), 1, years, today)).toBeNull();
  });

  it('the current period is always there, even with no reads in it', () => {
    const jan = '2027-01-15'; // nothing read in January 2027 or in 2027
    expect(stepPeriod(month(2026, 12), 1, months, jan)).toEqual(month(2027, 1));
    expect(stepPeriod(month(2027, 1), -1, months, jan)).toEqual(month(2026, 12));
    expect(stepPeriod(year(2026), 1, years, jan)).toEqual(year(2027));
    // A household with no reads at all: the current period is the only one.
    expect(stepPeriod(month(2027, 1), -1, [], jan)).toBeNull();
    expect(stepPeriod(month(2027, 1), 1, [], jan)).toBeNull();
  });

  it('never into the future: a pretend date in the past hides the later reads', () => {
    const pretend = '2025-02-10';
    expect(stepPeriod(month(2025, 2), 1, months, pretend)).toBeNull();
    expect(stepPeriod(month(2025, 1), 1, months, pretend)).toEqual(month(2025, 2));
    expect(stepPeriod(year(2025), 1, years, pretend)).toBeNull();
    expect(stepPeriod(month(2025, 2), -1, months, pretend)).toEqual(month(2025, 1));
  });

  it('all time has nothing to step; a period of the other unit is skipped', () => {
    expect(stepPeriod({ kind: 'all' }, -1, months, today)).toBeNull();
    expect(stepPeriod({ kind: 'all' }, 1, months, today)).toBeNull();
    expect(stepPeriod(month(2026, 12), -1, [...years, ...months], today)).toEqual(month(2026, 10));
  });
});

describe('the direction: one constant', () => {
  it('a swipe to the left (and →, and ›) is newer; to the right (←, ‹) is older', () => {
    expect(PERIOD_LEFT_STEP).toBe(1);
    expect(periodStepOf(swipeStep(-80, 0)!)).toBe(PERIOD_LEFT_STEP);
    expect(periodStepOf(swipeStep(80, 0)!)).toBe(-PERIOD_LEFT_STEP);
    expect(periodStepOf(keyStep('ArrowRight')!)).toBe(PERIOD_LEFT_STEP);
    expect(periodStepOf(keyStep('ArrowLeft')!)).toBe(-PERIOD_LEFT_STEP);
    // It follows the swipe's own reading of left, whatever SWIPE_LEFT_STEP is.
    expect(periodStepOf(SWIPE_LEFT_STEP)).toBe(PERIOD_LEFT_STEP);
  });
});

describe('shownPeriod: the period carried between the overview and the 3D view', () => {
  const now = stackPeriod('month', '2026-12-07');

  it('a period stepped to in the overview is what the 3D view opens on', () => {
    expect(shownPeriod(month(2026, 10), now)).toEqual(month(2026, 10));
  });

  it('nothing chosen (the filter row changed), another unit, or a period after now: the current one', () => {
    expect(shownPeriod(null, now)).toBe(now);
    expect(shownPeriod(year(2025), now)).toBe(now);
    expect(shownPeriod(month(2027, 1), now)).toBe(now);
    expect(shownPeriod(month(2026, 12), now)).toBe(now);
    expect(shownPeriod(month(2026, 10), stackPeriod('year', '2026-12-07'))).toEqual(year(2026));
    expect(shownPeriod(month(2026, 10), { kind: 'all' })).toEqual({ kind: 'all' });
  });

  it('every stack in a past period holds exactly what its 3D view shows for that period', () => {
    const readers = [{ id: 'pip', avatar: '🦊' }, { id: 'bo', avatar: '🐢' }];
    const all = stackItems(
      [
        { id: 'e1', reader_id: 'pip', isbn: '001', read_at: '2026-10-02T15:00:00.000Z' },
        { id: 'e2', reader_id: 'bo', isbn: '002', read_at: '2026-10-09T15:00:00.000Z' },
        { id: 'e3', reader_id: 'bo', isbn: '003', read_at: '2026-12-01T15:00:00.000Z' },
      ],
      readers,
      () => 'A book',
      { title: 'A book', avatar: '📖' },
    );
    const past = stepPeriod(now, -1, periodsWithReads(all, 'month', ny), '2026-12-07')!;
    expect(past).toEqual(month(2026, 10));
    const stacks = compareStacks(all, readers, 'pip', past, ny);
    expect(stacks.map((s) => s.items.length)).toEqual([2, 1, 1]);
    for (const s of stacks) expect(s.items).toEqual(filterStack(all, s.who, past, ny));
    expect(filterStack(all, FAMILY, shownPeriod(past, now), ny)).toHaveLength(2);
  });

  it('samePeriod compares kind and time', () => {
    expect(samePeriod(month(2026, 10), month(2026, 10))).toBe(true);
    expect(samePeriod(month(2026, 10), month(2026, 11))).toBe(false);
    expect(samePeriod(year(2026), month(2026, 1))).toBe(false);
  });
});

describe('periodLabel and the period words', () => {
  const t = strings.staircase;
  const locale = strings.app.locale;

  it('"2026" for a year, "Nov 2026" for a month, nothing for all time', () => {
    expect(periodLabel(year(2026), locale)).toBe('2026');
    expect(periodLabel(month(2026, 11), locale)).toBe('Nov 2026');
    expect(periodLabel(month(2025, 1), locale)).toBe('Jan 2025');
    expect(periodLabel({ kind: 'all' }, locale)).toBe('');
  });

  it('the bar’s buttons name where they go, and say when there’s nowhere to go', () => {
    expect(t.periodOlder).toContain('{period}');
    expect(t.periodNewer).toContain('{period}');
    expect(t.periodOlderNone).toBeTruthy();
    expect(t.periodNewerNone).toBeTruthy();
    expect(t.periodBarLabel).toBeTruthy();
    expect(t.stackWhenPeriod).toContain('{period}');
  });
});

describe('the overview’s swipes: stackSwipe’s classifier, kept off the pills and the period bar', () => {
  const pt = (x: number, y: number, id = 1): SwipePoint => ({ id, type: 'touch', x, y, primary: id === 1 });
  const el = (inside: string | null) => ({ closest: (sel: string) => (inside && sel.split(', ').includes(inside) ? {} : null) });

  it('touches on a name pill or the period bar are blocked; on a stack or the sky they aren’t', () => {
    expect(swipeBlocked(el('.stack-overview__name'))).toBe(true);
    expect(swipeBlocked(el('.stack-overview__period'))).toBe(true);
    expect(swipeBlocked(el(null))).toBe(false);
    expect(swipeBlocked(null)).toBe(true);
    expect(OVERVIEW_NO_SWIPE).toContain('.stack-overview__name');
  });

  it('a blocked touch never swipes; an open one does, clearly sideways and long enough', () => {
    const s = new SwipeTracker();
    s.start(pt(300, 400), swipeBlocked(el('.stack-overview__name')));
    s.move(pt(200, 400));
    expect(s.end(pt(150, 400))).toBeNull();
    s.start(pt(300, 400), swipeBlocked(el(null)));
    s.move(pt(250, 402));
    expect(s.end(pt(200, 404))).toBe(SWIPE_LEFT_STEP);
  });

  it('a vertical drag (scrolling the overview), the left edge and a second finger never swipe', () => {
    const s = new SwipeTracker();
    s.start(pt(200, 500));
    s.move(pt(203, 400));
    expect(s.end(pt(100, 300))).toBeNull();
    s.start(pt(SWIPE_EDGE - 1, 400));
    s.move(pt(SWIPE_EDGE + 100, 400));
    expect(s.end(pt(SWIPE_EDGE + 150, 400))).toBeNull();
    s.start(pt(300, 400, 1));
    s.start(pt(100, 400, 2));
    s.move(pt(150, 400, 1));
    expect(s.end(pt(150, 400, 1))).toBeNull();
  });
});
