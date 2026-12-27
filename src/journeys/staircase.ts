/**
 * Small pure helpers the Bookstack uses (unit-tested): a hash that is the same on every device, each
 * reader's colour, and which rows of a list are on screen.
 */

/** 32-bit FNV-1a: small, fast and the same on every device. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** A stable colour slot (0-based) for a reader, from their id. */
export function readerColorIndex(readerId: string, paletteSize: number): number {
  return paletteSize > 0 ? hashString(readerId) % paletteSize : 0;
}

/**
 * Colour slots (0-based) for a household's readers: each reader prefers the
 * slot from their id; when two collide, the later id (in sorted order) takes
 * the next free slot. Distinct for up to `paletteSize` readers.
 */
export function assignReaderColors(readerIds: readonly string[], paletteSize: number): Map<string, number> {
  const out = new Map<string, number>();
  if (paletteSize < 1) return out;
  const taken = new Set<number>();
  for (const id of [...new Set(readerIds)].sort()) {
    let slot = readerColorIndex(id, paletteSize);
    if (taken.size < paletteSize) while (taken.has(slot)) slot = (slot + 1) % paletteSize;
    taken.add(slot);
    out.set(id, slot);
  }
  return out;
}

export interface WindowInput {
  /** How far the list has scrolled past its own top, in px (may be negative). */
  scrollTop: number;
  viewportHeight: number;
  itemHeight: number;
  count: number;
  /** Extra items rendered above and below the visible ones. */
  buffer: number;
}

/** Items to render, as [start, end) indexes from the top of the list. */
export function visibleWindow({ scrollTop, viewportHeight, itemHeight, count, buffer }: WindowInput): {
  start: number;
  end: number;
} {
  if (count <= 0 || itemHeight <= 0) return { start: 0, end: 0 };
  const first = Math.floor(Math.max(0, scrollTop) / itemHeight);
  const last = Math.ceil((Math.max(0, scrollTop) + Math.max(0, viewportHeight)) / itemHeight);
  return { start: Math.max(0, Math.min(count, first - buffer)), end: Math.max(0, Math.min(count, last + buffer)) };
}
