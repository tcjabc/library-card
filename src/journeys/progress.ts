import { isConfirmedRead } from '../data/readRules';

/**
 * Journey progress, from a reader's read events (since 1.50.0). Every CONFIRMED read at or after
 * the journey started climbs one step, re-reads included, the same events the Bookstack counts
 * (src/staircase/stackItems.ts). A read counts from when the child read it (read_at), not when a
 * grown-up confirmed it: a pending read never counts, and once confirmed it fills its step from
 * its read time. Before 1.50.0 only a book's FIRST read counted. Pure, so it is unit-tested.
 */

/** What progress reads from a read event (status missing on older events: confirmed). */
export type JourneyRead = { id: string; isbn: string; read_at: string; status?: string | null };

export interface FilledStep {
  /** 1-based. */
  step: number;
  isbn: string;
  read_at: string;
}

const readOrder = (a: JourneyRead, b: JourneyRead) =>
  a.read_at < b.read_at ? -1 : a.read_at > b.read_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Reads that count towards a journey started at `startedAt`, in the order they filled steps. */
function counting(reads: readonly JourneyRead[], startedAt: string): JourneyRead[] {
  return reads.filter((r) => isConfirmedRead(r) && r.read_at >= startedAt).sort(readOrder);
}

/** Steps climbed: confirmed reads since the start, re-reads included, capped at `steps`. */
export function journeyProgress(reads: readonly JourneyRead[], startedAt: string, steps: number): number {
  return Math.min(steps, counting(reads, startedAt).length);
}

export function isComplete(progress: number, steps: number): boolean {
  return steps > 0 && progress >= steps;
}

/** Books still needed. */
export function booksToGo(progress: number, steps: number): number {
  return Math.max(0, steps - progress);
}

/**
 * Which read filled each step: by read_at, ties broken by the event id (the same on every device).
 * A book read twice fills two steps. Only the first `steps` reads count.
 */
export function filledSteps(reads: readonly JourneyRead[], startedAt: string, steps: number): FilledStep[] {
  return counting(reads, startedAt)
    .slice(0, Math.max(0, steps))
    .map((r, i) => ({ step: i + 1, isbn: r.isbn, read_at: r.read_at }));
}
