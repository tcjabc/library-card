/**
 * The Family Staircase's book sheet (pure, unit-tested): its three states, how taps, drags,
 * Escape and the browser's Back move between them, how tall each state is, and which book it
 * shows.
 *
 * - collapsed: the bar under the pile, as before (the book at the eye line).
 * - half: over the lower part of the screen, leaving the book at the eye line in view; the pile
 *   above still scrolls and the sheet follows the book at the eye line.
 * - full: the whole area under the header; the pile can't be reached (and isn't drawn).
 *
 * The sheet lies over the pile and never changes its size, so the camera and K stay as they are.
 *
 * Side mode (the landscape band, docs/layout.md): the sheet lives in the rail beside the pile and
 * never covers it, so it has two states, collapsed and half ("open": up to the foot of the rail's
 * controls), and the pile is always drawn and always swipes. A sheet that was full when the screen
 * turned becomes half (fitState); the history entry stays, since both are open.
 */

export const SHEET_STATES = ['collapsed', 'half', 'full'] as const;
export type SheetState = (typeof SHEET_STATES)[number];

/** How much of the sheet shows in each state (px from the bottom of the page). */
export interface SheetHeights {
  collapsed: number;
  half: number;
  full: number;
}

/** A drag that ends faster than this (px per ms) is a flick: it goes on to the next state that way. */
export const FLICK_SPEED = 0.4;
/** A press that moves less than this (px) is a tap. */
export const TAP_SLOP = 8;

export type SheetEvent =
  /** A tap on the bar: collapsed opens to half; half or full closes. */
  | { type: 'tap' }
  | { type: 'escape' }
  /** The browser's Back button (or gesture). */
  | { type: 'back' }
  /**
   * A drag on the bar ended with `visible` px showing, moving at `velocity` px/ms (up is positive),
   * among `states` (sheetStates; all three when left out).
   */
  | { type: 'drag'; visible: number; velocity: number; heights: SheetHeights; states?: readonly SheetState[] };

/** The states the sheet has in side mode (in the rail beside the pile): it never covers the pile. */
export const SIDE_SHEET_STATES = ['collapsed', 'half'] as const satisfies readonly SheetState[];

/** The states the sheet moves between, beside the pile (side) or over it. */
export function sheetStates(side: boolean): readonly SheetState[] {
  return side ? SIDE_SHEET_STATES : SHEET_STATES;
}

/** A state the layout has: full becomes half beside the pile (a turn of the screen); the rest stay. */
export function fitState(state: SheetState, side: boolean): SheetState {
  return side && state === 'full' ? 'half' : state;
}

/** Whether the sheet covers the pile: then the pile isn't drawn and doesn't swipe. Never in side mode. */
export function coversPile(state: SheetState, side: boolean): boolean {
  return !side && state === 'full';
}

export function isExpanded(state: SheetState): boolean {
  return state !== 'collapsed';
}

export function nextSheetState(state: SheetState, event: SheetEvent): SheetState {
  switch (event.type) {
    case 'tap':
      return state === 'collapsed' ? 'half' : 'collapsed';
    case 'escape':
    case 'back':
      return 'collapsed';
    case 'drag':
      return snapState(event.visible, event.velocity, event.heights, event.states);
  }
}

/**
 * Where a drag comes to rest among `states` (lowest first): after a flick, the next state on in the
 * flick's direction from where the finger let go; otherwise the nearest state.
 */
export function snapState(visible: number, velocity: number, heights: SheetHeights, states: readonly SheetState[] = SHEET_STATES): SheetState {
  const ordered = states.map((state) => ({ state, height: heights[state] }));
  if (velocity >= FLICK_SPEED) {
    return ordered.find((s) => s.height > visible + 1)?.state ?? ordered[ordered.length - 1].state;
  }
  if (velocity <= -FLICK_SPEED) {
    return [...ordered].reverse().find((s) => s.height < visible - 1)?.state ?? ordered[0].state;
  }
  let best = ordered[0];
  for (const s of ordered) if (Math.abs(s.height - visible) < Math.abs(best.height - visible)) best = s;
  return best.state;
}

/** How much shows while the finger holds the sheet `dy` px above (positive) or below where it started. */
export function dragVisible(start: number, dy: number, heights: SheetHeights): number {
  return Math.min(heights.full, Math.max(heights.collapsed, start + dy));
}

export interface SheetLayout {
  /** The page's height (px). */
  page: number;
  /** The header's bottom edge, from the top of the page (px): the pile starts here. */
  headerBottom: number;
  /** The pile's height (px): its eye line is half-way down. */
  view: number;
  /** The collapsed bar's height, with the bottom safe area (px). */
  bar: number;
  /** How far below the eye line the book there can reach, with a gap (px; stackProjection.eyeLineReach). */
  reach: number;
  /** The least the half state adds over the bar (px), on screens too short to leave the book in view. */
  minHalf: number;
}

export function sheetHeights({ page, headerBottom, view, bar, reach, minHalf }: SheetLayout): SheetHeights {
  const full = Math.max(bar, page - headerBottom);
  // The sheet's top edge sits just below the book at the eye line.
  const halfTop = headerBottom + view / 2 + reach;
  const half = Math.min(full, Math.max(page - halfTop, bar + minHalf));
  return { collapsed: bar, half, full };
}

/** Side mode's layout: the sheet in the rail, under the rail's controls. */
export interface SideSheetLayout {
  /** The page's height (px). */
  page: number;
  /** The bottom of the rail's header row (Back, the mode and sound buttons), from the top of the page: the open sheet never covers it (px). */
  headerBottom: number;
  /** The bottom of the rail's controls (the title, the filters, the stack switcher), from the top of the page (px). */
  controlsBottom: number;
  /** The collapsed bar's height, with the bottom safe area (px). */
  bar: number;
  /** The least the open sheet adds over the bar (px), when the controls leave less (a phone). */
  minHalf: number;
}

/**
 * Side mode: collapsed is the bar at the foot of the rail; open (half, and full the same, which
 * side mode never uses) reaches up to the foot of the rail's controls, so they stay in reach, or
 * shows at least `minHalf` over the bar (then covering the lower controls, never the header row).
 */
export function sideSheetHeights({ page, headerBottom, controlsBottom, bar, minHalf }: SideSheetLayout): SheetHeights {
  const most = Math.max(bar, page - headerBottom);
  const open = Math.min(most, Math.max(page - controlsBottom, bar + minHalf));
  return { collapsed: bar, half: open, full: open };
}

/** In half (and collapsed) the sheet shows the book at the eye line; full keeps the book it opened on. */
export function sheetBook<T>(state: SheetState, centre: T | null, held: T | null): T | null {
  return state === 'full' ? (held ?? centre) : centre;
}

/**
 * The browser history entry the sheet keeps while it's open, so Back closes it: "push" one when
 * it opens, "pop" it when it closes some other way (a tap, a drag, Escape), nothing when Back
 * itself closed it or it moves between half and full.
 */
export function historyStep(prev: SheetState, next: SheetState, byBack: boolean): 'push' | 'pop' | null {
  if (!isExpanded(prev) && isExpanded(next)) return 'push';
  if (isExpanded(prev) && !isExpanded(next)) return byBack ? null : 'pop';
  return null;
}
