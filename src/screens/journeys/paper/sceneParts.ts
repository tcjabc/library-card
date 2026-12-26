import { gapFor, type Layer, type LayerPiece, type Layout, type Passer, type PaperScene, type Piece } from '../../../journeys/paperScene';

/** What more than one paper journey's scene is put together from. */

/** A view's height, near enough, for spacing things out along a journey (px). */
const VIEW = 844;

/**
 * Things spread out along a layer behind the track, `spacing` px apart in it, from the first view to the
 * last: `pick` says what's `share` of the way along (0 the start, 1 the finish end), or nothing.
 */
export function drift(scene: Pick<PaperScene, 'direction' | 'layout'>, factor: number, spacing: number, pick: (share: number, i: number) => Omit<LayerPiece, 'top' | 'at' | 'v'> | null): Layer {
  const up = scene.direction === 'up';
  return {
    factor,
    pieces: (steps) => {
      const travel = Math.max(1, (scene.layout(steps).height - VIEW) * factor);
      const list: LayerPiece[] = [];
      for (let i = 0, from = VIEW - spacing / 2; from > -travel; i++, from -= spacing) {
        // In the first view it's simply there; after that it comes in at the edge the view goes towards.
        const at = Math.max(0, -from / travel);
        const v = Math.max(0, from) / VIEW;
        const piece = pick(at, i);
        if (piece) list.push({ ...piece, at, v: up ? v : 1 - v });
      }
      return list;
    },
  };
}

/** The scroll position (px) that has a step a little above the middle of the view. */
export const whenAt = ({ steps, disc }: Layout, step: number): number => disc(Math.min(Math.max(step, 0.5), steps)).y - 364;

/** The share of the way (a layer piece's `at`) at which a step is in the middle of the view. */
export function shareAt(layout: Layout, step: number): number {
  const down = (whenAt(layout, step) - 58) / Math.max(1, layout.height - VIEW);
  // A journey that goes up starts at the bottom.
  return Math.min(1, Math.max(0, layout.disc(1).y > layout.disc(layout.steps).y ? 1 - down : down));
}

/** Passers every `books` books from `first` on, while they're between two shares of the journey. */
export function every(layout: Layout, books: number, first: number, make: (at: number, i: number) => Passer, [from, to]: readonly [number, number] = [0, 1]): Passer[] {
  const { steps } = layout;
  const list: Passer[] = [];
  const last = Math.max(first, from * steps) + (to - from) * steps;
  for (let step = Math.max(first, from * steps), i = 0; step <= Math.min(steps, Math.max(last, first)); step += books, i++) list.push(make(whenAt(layout, step), i));
  return list;
}

/** A chain's step: its big link, and the small ones down to the book below (`tail` px of them, or up to the one above). */
export const chainStep = (
  { steps, disc }: Pick<Layout, 'steps' | 'disc'>,
  step: number,
  read: boolean,
  { tail = gapFor(steps), above = false, unread = 'unread' }: { tail?: number; above?: boolean; unread?: string } = {},
): Piece[] => {
  const colour = read ? 'read' : unread;
  const { y } = disc(step);
  return [
    ...(tail > 0 ? [{ pic: `chain-${colour}`, y: above ? y + 26 - tail : y + 26, h: tail - 52, tile: 'y' as const }] : []),
    { pic: `link-${colour}`, y: y - 42 },
  ];
};
