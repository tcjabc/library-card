import {
  COLOURS_KEY,
  SHAPES_KEY,
  coverKey,
  parseColours,
  parseShapes,
  serialiseColours,
  serialiseShapes,
  type StoredColours,
  type StoredShapes,
} from './coverColour';

/**
 * This device's cover colour and shape caches (localStorage "library-card:cover-colours" and
 * "library-card:cover-shapes", coverColour.ts), read once per page and shared. The Family
 * Staircase fills them (coverArt.ts, which reads the colours through pixelGuard.ts); the cover
 * shelf (src/books/shelf) only looks them up, with cachedCoverLook, to show a cover's own colour
 * and shape before its picture arrives. Nothing here reads pixels.
 */

/** A cache is written this long after its last new entry (ms). */
const SAVE_AFTER_MS = 1000;

let colours: StoredColours | null = null;
let coloursTimer = 0;
let shapes: StoredShapes | null = null;
let shapesTimer = 0;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, text: string): void {
  try {
    window.localStorage.setItem(key, text);
  } catch {
    // No room or no storage: kept for this visit only.
  }
}

/** The colour cache (the staircase adds to it, then calls saveColoursSoon). */
export function storedColours(): StoredColours {
  if (!colours) colours = parseColours(read(COLOURS_KEY));
  return colours;
}

/** The shape cache (the staircase adds to it, then calls saveShapesSoon). */
export function storedShapes(): StoredShapes {
  if (!shapes) shapes = parseShapes(read(SHAPES_KEY));
  return shapes;
}

export function saveColoursSoon(): void {
  window.clearTimeout(coloursTimer);
  coloursTimer = window.setTimeout(() => {
    if (colours) write(COLOURS_KEY, serialiseColours(colours));
  }, SAVE_AFTER_MS);
}

export function saveShapesSoon(): void {
  window.clearTimeout(shapesTimer);
  shapesTimer = window.setTimeout(() => {
    if (shapes) write(SHAPES_KEY, serialiseShapes(shapes));
  }, SAVE_AFTER_MS);
}

/** Forget this page's copies (tests, or after "Reset this device" cleared the stored ones). */
export function forgetCoverColours(): void {
  colours = null;
  shapes = null;
}

export interface CoverLook {
  /** The cover's main colour ("#rrggbb"), if this device has read it. */
  colour: string | null;
  /** Its shape (width ÷ height), if known. */
  aspect: number | null;
}

/**
 * What this device already knows about a catalogue cover, for its placeholder: read-only, a
 * lookup (a photo's entry is keyed by its bytes' hash, so a photo URL finds nothing).
 */
export function cachedCoverLook(url: string | null): CoverLook {
  const key = url ? coverKey(url) : null;
  if (!key) return { colour: null, aspect: null };
  return { colour: storedColours().get(key) || null, aspect: storedShapes().get(key) ?? null };
}
