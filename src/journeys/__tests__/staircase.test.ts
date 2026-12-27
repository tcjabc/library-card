import { describe, expect, it } from 'vitest';
import {
  assignReaderColors,
  readerColorIndex,
  visibleWindow,
} from '../staircase';

describe('readerColorIndex', () => {
  it('is stable and within the palette', () => {
    expect(readerColorIndex('reader-1', 8)).toBe(readerColorIndex('reader-1', 8));
    for (const id of ['a', 'b', 'c', 'some-uuid']) expect(readerColorIndex(id, 8)).toBeLessThan(8);
    expect(readerColorIndex('a', 0)).toBe(0);
  });
});

describe('assignReaderColors', () => {
  it('gives up to 8 readers different colours, the same whatever order they come in', () => {
    const ids = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];
    const colours = assignReaderColors(ids, 8);
    expect(new Set(colours.values()).size).toBe(8);
    expect(assignReaderColors([...ids].reverse(), 8)).toEqual(colours);
  });

  it('wraps round when there are more readers than colours', () => {
    const colours = assignReaderColors(['a', 'b', 'c'], 2);
    expect(colours.size).toBe(3);
    for (const slot of colours.values()) expect(slot).toBeLessThan(2);
  });
});

describe('visibleWindow', () => {
  const base = { itemHeight: 100, viewportHeight: 800, count: 1000, buffer: 5 };

  it('covers the viewport plus a buffer each side', () => {
    expect(visibleWindow({ ...base, scrollTop: 0 })).toEqual({ start: 0, end: 13 });
    expect(visibleWindow({ ...base, scrollTop: 5000 })).toEqual({ start: 45, end: 63 });
  });

  it('clamps at both ends', () => {
    expect(visibleWindow({ ...base, scrollTop: -300 })).toEqual({ start: 0, end: 13 });
    expect(visibleWindow({ ...base, scrollTop: 99_950 })).toEqual({ start: 994, end: 1000 });
    expect(visibleWindow({ ...base, count: 3, scrollTop: 0 })).toEqual({ start: 0, end: 3 });
    expect(visibleWindow({ ...base, count: 0, scrollTop: 0 })).toEqual({ start: 0, end: 0 });
  });

  it('renders only a small slice of 1,000 steps', () => {
    const { start, end } = visibleWindow({ ...base, scrollTop: 40_000 });
    expect(end - start).toBeLessThanOrEqual(20);
  });
});
