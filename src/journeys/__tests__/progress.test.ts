import { describe, expect, it } from 'vitest';
import { scaleStages } from '../resolve';
import { booksToGo, filledSteps, isComplete, journeyProgress, type JourneyRead } from '../progress';

// Journey progress (1.50.0): every CONFIRMED read since the journey started, re-reads included, by
// read time; pending reads never count.

let next = 0;
const read = (isbn: string, read_at: string, status: 'confirmed' | 'pending' | undefined = 'confirmed', id = `e${String(++next).padStart(3, '0')}`): JourneyRead => ({
  id,
  isbn,
  read_at,
  status,
});
const START = '2026-03-01T00:00:00.000Z';

describe('journeyProgress', () => {
  it('counts every confirmed read since the start, re-reads included', () => {
    const reads = [read('A', '2026-03-02T00:00:00.000Z'), read('A', '2026-03-03T00:00:00.000Z'), read('A', '2026-03-04T00:00:00.000Z'), read('B', '2026-03-05T00:00:00.000Z')];
    expect(journeyProgress(reads, START, 10)).toBe(4);
  });

  it('pending reads never count', () => {
    expect(journeyProgress([read('A', '2026-03-02T00:00:00.000Z', 'pending'), read('B', '2026-03-03T00:00:00.000Z')], START, 10)).toBe(1);
  });

  it('a read confirmed later starts counting, from its read time (not the confirmation)', () => {
    const waiting = read('A', '2026-03-02T00:00:00.000Z', 'pending', 'late');
    expect(journeyProgress([waiting], START, 10)).toBe(0);
    const confirmed = { ...waiting, status: 'confirmed' };
    expect(journeyProgress([confirmed], START, 10)).toBe(1);
    expect(filledSteps([confirmed], START, 10)).toEqual([{ step: 1, isbn: 'A', read_at: '2026-03-02T00:00:00.000Z' }]);
    // Read before the journey started and confirmed after: it was read before, so it never counts.
    expect(journeyProgress([{ ...read('B', '2026-02-27T00:00:00.000Z'), status: 'confirmed' }], START, 10)).toBe(0);
  });

  it('events from before reads had a status count as confirmed', () => {
    expect(journeyProgress([read('A', '2026-03-02T00:00:00.000Z', undefined)], START, 10)).toBe(1);
  });

  it('a read exactly at the start counts; reads before it never do, even of a book re-read since', () => {
    const reads = [read('A', '2026-02-20T00:00:00.000Z'), read('B', START), read('A', '2026-03-04T00:00:00.000Z')];
    expect(journeyProgress(reads, START, 10)).toBe(2);
    expect(journeyProgress([read('C', '2026-02-28T23:59:59.999Z')], START, 10)).toBe(0);
  });

  it('is capped at the journey length', () => {
    const reads = Array.from({ length: 7 }, (_, i) => read('A', `2026-03-0${i + 2}T00:00:00.000Z`));
    expect(journeyProgress(reads, START, 5)).toBe(5);
    expect(isComplete(journeyProgress(reads, START, 5), 5)).toBe(true);
  });

  it('a custom journey raised to a longer length keeps going: the same reads, a bigger cap', () => {
    const reads = Array.from({ length: 8 }, (_, i) => read(`B${i % 3}`, `2026-03-0${i + 2}T00:00:00.000Z`));
    expect(journeyProgress(reads, START, 6)).toBe(6);
    expect(journeyProgress(reads, START, 12)).toBe(8);
    expect(booksToGo(journeyProgress(reads, START, 12), 12)).toBe(4);
    expect(scaleStages({ steps: 6, stages: [{ step: 3, label: 'Half' }, { step: 6, label: 'Top' }] }, 12).map((s) => s.step)).toEqual([6, 12]);
  });

  it('is 0 with nothing read', () => {
    expect(journeyProgress([], START, 5)).toBe(0);
  });
});

describe('isComplete and booksToGo', () => {
  it('complete when every step is filled', () => {
    expect([isComplete(4, 5), isComplete(5, 5), isComplete(6, 5), isComplete(0, 0)]).toEqual([false, true, true, false]);
    expect([booksToGo(3, 10), booksToGo(10, 10), booksToGo(12, 10)]).toEqual([7, 0, 0]);
  });
});

describe('filledSteps', () => {
  it('fills steps in read order, ties broken by the event id; a re-read fills a step of its own', () => {
    const reads = [
      read('Z', '2026-03-02T00:00:00.000Z', 'confirmed', 'e-b'),
      read('M', '2026-03-03T00:00:00.000Z', 'confirmed', 'e-c'),
      read('B', '2026-03-02T00:00:00.000Z', 'confirmed', 'e-a'),
      read('Z', '2026-03-04T00:00:00.000Z', 'confirmed', 'e-d'),
      read('P', '2026-03-05T00:00:00.000Z', 'pending', 'e-e'),
      read('old', '2026-01-01T00:00:00.000Z', 'confirmed', 'e-f'),
    ];
    expect(filledSteps(reads, START, 10).map((s) => [s.step, s.isbn])).toEqual([
      [1, 'B'],
      [2, 'Z'],
      [3, 'M'],
      [4, 'Z'],
    ]);
  });

  it('only the first `steps` reads fill steps', () => {
    const reads = ['A', 'B', 'C'].map((isbn, i) => read(isbn, `2026-03-0${i + 2}T00:00:00.000Z`));
    expect(filledSteps(reads, START, 2).map((s) => s.isbn)).toEqual(['A', 'B']);
  });
});
