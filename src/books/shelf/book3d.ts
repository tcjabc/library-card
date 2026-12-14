/**
 * The spine shelf's pulled-out book (prototype, #/dev/shelf; docs/layout.md): where the 3D book
 * stands in each of its poses (pure, unit-tested; SpineBook3D.tsx draws it).
 *
 * The book is one CSS 3D box the size of the flat spine it stands for (w × h, its thickness and
 * height), d deep (its cover's width: the height times the cover's shape). Its spine is the box's
 * front face, at z = 0; the front cover is its right-hand face (a spine's title reads top to
 * bottom, so the front cover is on the right), the back cover its left, the page edges on top
 * and at the back. Every pose is the same list of transforms, so a CSS transition between two
 * poses moves each part smoothly:
 *
 *   translate3d(x, y, 0) scale3d(k, k, k) translateZ(z) rotateY(turn) rotateX(tip)
 *
 * about the pivot: a point on the bottom edge of the spine, `pivot` px from its left (the
 * --spine-book-pivot share of its width; 1 = the edge where spine meets front cover).
 */

/** Where the flat spine stands on screen (px, untransformed: the row's spine box) and the book's size. */
export interface BookGeometry {
  left: number;
  top: number;
  /** The spine's thickness and height (px). */
  width: number;
  height: number;
  /** The book's depth: its front cover's width (px). */
  depth: number;
  /** The pivot's distance from the spine's left edge (px). */
  pivot: number;
}

/** The flat selected spine's rise at rest (SpineRow: --spine-raise px, --spine-grow). */
export interface FlatRise {
  raise: number;
  grow: number;
}

/** How the book comes out of the row (theme.css: --spine-book-*). */
export interface BookLook {
  /** The turn about the pivot (degrees; the cover comes round towards the reader). */
  turn: number;
  /** How far the book comes forward: a share of its depth. */
  pull: number;
  /** A small tip about the horizontal axis (degrees; the top towards the reader shows more page edge). */
  tip: number;
}

export interface Pose {
  x: number;
  y: number;
  k: number;
  z: number;
  turn: number;
  tip: number;
}

/** Shapes beyond these are drawn at these: a cover is never a sliver or a long strip. */
export const DEPTH_ASPECT: readonly [number, number] = [0.45, 1.6];

/** The book's depth for a spine `height` px tall and a cover `aspect` (width ÷ height) wide. */
export function bookDepth(height: number, aspect: number): number {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return Math.max(0, height) * Math.min(DEPTH_ASPECT[1], Math.max(DEPTH_ASPECT[0], a));
}

/** The pivot (px from the spine's left) for a share of its width, kept on the spine. */
export function pivotAt(width: number, share: number): number {
  const s = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 1;
  return width * s;
}

/**
 * The book exactly where the flat selected spine is at rest: raised by `raise` and grown by
 * `grow` about the middle of its bottom edge (the flat spine's transform origin), so the one can
 * stand in for the other in the same frame.
 */
export function inRowPose(g: BookGeometry, flat: FlatRise): Pose {
  const k = 1 + flat.grow;
  return {
    x: (g.width / 2 - g.pivot) * (1 - k),
    y: -flat.raise,
    k,
    z: 0,
    turn: 0,
    tip: 0,
  };
}

/** Pulled out at rest: forward a share of its depth, turned about the pivot so its cover shows, tipped a little. */
export function pulledPose(g: BookGeometry, flat: FlatRise, look: BookLook): Pose {
  return {
    ...inRowPose(g, flat),
    z: look.pull * g.depth,
    turn: -look.turn,
    tip: look.tip,
  };
}

/**
 * The pose moved so the book's foot at the pivot (its nearest point at the bottom) stays where the
 * raised flat spine's is once the camera's perspective has made the book bigger: the book grows
 * up and out from its place on the plank, never down through it. The camera is `perspective` px
 * away, looking at `eye` (on screen).
 */
export function onPlank(pose: Pose, g: BookGeometry, flat: FlatRise, eye: { x: number; y: number }, perspective: number): Pose {
  const near = pose.k * pose.z;
  if (!(perspective > near) || near <= 0) return pose;
  const s = perspective / (perspective - near);
  const footX = g.left + g.width / 2 + (g.pivot - g.width / 2) * (1 + flat.grow);
  const footY = g.top + g.height - flat.raise;
  const dx = eye.x + (footX - eye.x) / s - footX;
  const dy = eye.y + (footY - eye.y) / s - footY;
  return { ...pose, x: pose.x + dx, y: pose.y + dy };
}

/** A point of the book (px from the spine's top left; z towards the reader) on screen under a pose, before the camera: x, y and its z. */
export function placePoint(pose: Pose, g: BookGeometry, point: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  let x = point.x - g.pivot;
  let y = point.y - g.height;
  let z = point.z;
  const rx = (pose.tip * Math.PI) / 180;
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  const ry = (pose.turn * Math.PI) / 180;
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  z += pose.z;
  return { x: x * pose.k + pose.x + g.left + g.pivot, y: y * pose.k + pose.y + g.top + g.height, z: z * pose.k };
}

/** The topmost point of the book on screen, through a camera `perspective` px away looking at `eye` (its top's four corners). */
export function projectedTop(pose: Pose, g: BookGeometry, eye: { x: number; y: number }, perspective: number): number {
  let top = Infinity;
  for (const x of [0, g.width]) {
    for (const z of [0, -g.depth]) {
      const p = placePoint(pose, g, { x, y: 0, z });
      const s = perspective > p.z ? perspective / (perspective - p.z) : 1;
      top = Math.min(top, eye.y + (p.y - eye.y) * s);
    }
  }
  return top;
}

/**
 * The pulled-out pose on the plank (onPlank) and no taller than the room: where its top would
 * rise above `roomTop` (the row's top, on screen) the book is made smaller about its foot until
 * it fits.
 */
export function fitPulled(pose: Pose, g: BookGeometry, flat: FlatRise, eye: { x: number; y: number }, perspective: number, roomTop: number): Pose {
  const at = (k: number) => onPlank({ ...pose, k }, g, flat, eye, perspective);
  const whole = at(pose.k);
  if (projectedTop(whole, g, eye, perspective) >= roomTop) return whole;
  let lo = pose.k * 0.3;
  let hi = pose.k;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (projectedTop(at(mid), g, eye, perspective) >= roomTop) lo = mid;
    else hi = mid;
  }
  return at(lo);
}

/** A box on screen (px). */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Square to the screen with the front cover over `target` (the focus view's cover, on screen):
 * turned a quarter about the pivot (the cover then faces the reader), moved back so the cover
 * lies in the screen's plane (z = 0: no perspective changes its size there), grown to the
 * target's height, its bottom left corner on the target's.
 */
export function expandedPose(g: BookGeometry, target: Rect): Pose {
  const k = g.height > 0 ? target.height / g.height : 1;
  const originX = g.left + g.pivot;
  const originY = g.top + g.height;
  return {
    x: target.left - originX,
    y: target.top + target.height - originY,
    k,
    z: -(g.width - g.pivot),
    turn: -90,
    tip: 0,
  };
}

const n = (v: number, digits = 2) => (Number.isFinite(v) ? Number(v.toFixed(digits)) : 0);

/** A pose as a CSS transform (always the same functions, so any two poses transition smoothly). */
export function poseTransform(p: Pose): string {
  const k = n(p.k, 4);
  return `translate3d(${n(p.x)}px, ${n(p.y)}px, 0px) scale3d(${k}, ${k}, ${k}) translateZ(${n(p.z)}px) rotateY(${n(p.turn)}deg) rotateX(${n(p.tip)}deg)`;
}

/** The transform origin: the pivot on the spine's bottom edge, in the spine's plane. */
export function pivotOrigin(g: BookGeometry): string {
  return `${n(g.pivot)}px ${n(g.height)}px 0px`;
}

/** The camera (perspective origin, on screen): over the middle of the book, `eye` px above its raised top. */
export function eyePoint(g: BookGeometry, flat: FlatRise, eye: number): { x: number; y: number } {
  const raisedTop = g.top + g.height - g.height * (1 + flat.grow) - flat.raise;
  return { x: g.left + g.width / 2, y: raisedTop - eye };
}
