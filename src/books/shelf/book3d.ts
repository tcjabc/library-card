/**
 * The spine shelf's pulled-out book (prototype, #/dev/shelf; docs/layout.md): where the 3D book
 * stands in each of its poses on the angled shelf (pure, unit-tested; SpineBook3D.tsx draws it,
 * SpineShelf.tsx moves it).
 *
 * The shelf, not the book, is turned: the row (SpineRow's .spine-row) has the camera, and its
 * scroller, its plank and the 3D books' layer are each turned `angle` degrees about the row's
 * vertical middle (rotateY), the selected spine on that axis. So the spines recede to one side
 * and the front covers (each book's right-hand face: a spine's title reads top to bottom) face
 * the reader a little, while a book never turns about its upright axis to show its cover.
 *
 * The book is one CSS 3D box the size of the flat spine it stands for (w × h: its thickness and
 * height), d deep (its cover's width: the height times the cover's shape), its spine the front
 * face at z = 0 in the row's plane, the rest behind it. It comes out in two stages, each on its
 * own element so each has its own timing: it SLIDES straight out of the row towards the reader
 * (translateZ, on the outer element, with the flat spine's rise and growth), and once it is
 * clear of the row it TIPS about its foot, the middle of its bottom front edge, the top coming
 * towards the reader (rotateX, on the inner one). Neither moves it sideways in the row, so it
 * stays in its own slot the whole time. Going back, it tips back first, then slides in.
 *
 * All of it is plain 4 × 4 matrices in CSS's own conventions (y down, z towards the reader,
 * rotateX / rotateY as CSS turns them), so the projections here match the page's.
 */

/** A 4 × 4 matrix, row by row (m[row * 4 + column]), acting on column vectors. */
export type Mat4 = readonly number[];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const rad = (deg: number) => (deg * Math.PI) / 180;

export function mul(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) out[r * 4 + c] += a[r * 4 + i] * b[i * 4 + c];
  return out;
}

/** Products left to right: chain(A, B, C) applies C first, as a CSS transform list does. */
export function chain(...ms: Mat4[]): Mat4 {
  return ms.reduce((acc, m) => mul(acc, m), IDENTITY);
}

export const translate = (x: number, y: number, z = 0): Mat4 => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
export const scale = (k: number): Mat4 => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1];
/** CSS rotateX: a positive angle takes the top (−y) away from the reader. */
export function rotateX(deg: number): Mat4 {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
}
/** CSS rotateY: a positive angle takes the right-hand side (+x) away from the reader. */
export function rotateY(deg: number): Mat4 {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
}
/** CSS perspective `p` px seen from `origin` (the perspective-origin, in the same box). */
export function perspective(p: number, origin: { x: number; y: number }): Mat4 {
  const persp: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, p > 0 ? -1 / p : 0, 1];
  return chain(translate(origin.x, origin.y), persp, translate(-origin.x, -origin.y));
}

/** A point through a matrix (with the perspective's divide). */
export function apply(m: Mat4, p: Vec3): Vec3 {
  const x = m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3];
  const y = m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7];
  const z = m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11];
  const w = m[12] * p.x + m[13] * p.y + m[14] * p.z + m[15];
  const d = Math.abs(w) > 1e-9 ? w : 1e-9;
  return { x: x / d, y: y / d, z: z / d };
}

/** The angled shelf: the row's box (px), its turn and its camera (the tokens: --spine-shelf-*). */
export interface ShelfView {
  /** The row's box (.spine-row: the scroller, the plank and the books' layer all fill it). */
  width: number;
  height: number;
  /** The row's turn about its vertical middle (degrees, as CSS rotateY: negative brings the right-hand end nearer). */
  angle: number;
  /** The camera's distance (px), and its height: px down from the row's top (the perspective origin, over the row's middle). */
  perspective: number;
  eyeY: number;
}

/** The row's vertical axis (the transform origin of everything turned with it: its middle). */
export const axisOf = (v: ShelfView) => ({ x: v.width / 2, y: v.height / 2 });
/** The camera's place (the row's perspective-origin). */
export const eyeOf = (v: ShelfView) => ({ x: v.width / 2, y: v.eyeY });

/** The shelf's turn (the scroller's, the plank's and the books' layer's transform). */
export function shelfMatrix(v: ShelfView): Mat4 {
  const c = axisOf(v);
  return chain(translate(c.x, c.y), rotateY(v.angle), translate(-c.x, -c.y));
}

/** The camera and the shelf's turn: from the row's own coordinates to where they show in the row's box. */
export function viewMatrix(v: ShelfView): Mat4 {
  return chain(perspective(v.perspective, eyeOf(v)), shelfMatrix(v));
}

/** Where the flat spine stands in the row (px from the scroller's box: its layout box, never moved), and the book's depth. */
export interface BookBox {
  left: number;
  top: number;
  width: number;
  height: number;
  /** The book's depth: its front cover's width (px). */
  depth: number;
}

/** The flat selected spine's rise at rest (SpineRow: --spine-raise px, --spine-grow). */
export interface FlatRise {
  raise: number;
  grow: number;
}

/**
 * A pose in the row: the outer element moves the book `y` px down (negative: up) and `z` px
 * towards the reader and grows it `k` times, about its foot; the inner one tips it `tip`
 * degrees about the same point, its top towards the reader.
 */
export interface RowPose {
  y: number;
  z: number;
  k: number;
  tip: number;
}

/** How the book comes out (theme.css: --spine-book-*). */
export interface BookLook {
  /** How far it slides out: a share of its depth (1: just clear of the row); 0: it only tips. */
  pull: number;
  /** How far it tips, its top towards the reader (degrees). */
  tilt: number;
}

/** Shapes beyond these are drawn at these: a cover is never a sliver or a long strip. */
export const DEPTH_ASPECT: readonly [number, number] = [0.45, 1.6];

/** The book's depth for a spine `height` px tall and a cover `aspect` (width ÷ height) wide. */
export function bookDepth(height: number, aspect: number): number {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return Math.max(0, height) * Math.min(DEPTH_ASPECT[1], Math.max(DEPTH_ASPECT[0], a));
}

/** The book's foot: the middle of its spine's bottom edge (both stages' transform origin, the flat spine's too). */
export const footOf = (b: BookBox) => ({ x: b.width / 2, y: b.height });

/** Its eight corners, in its own box (z towards the reader: the spine at 0, the fore-edge at −depth). */
export function corners(b: BookBox): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [0, b.width]) for (const y of [0, b.height]) for (const z of [0, -b.depth]) out.push({ x, y, z });
  return out;
}

/** The book in the row's own coordinates (before the shelf's turn and the camera), `dx` px along the row from where it came out. */
export function bookMatrix(b: BookBox, pose: RowPose, dx = 0): Mat4 {
  const f = footOf(b);
  return chain(translate(b.left + dx + f.x, b.top + f.y), translate(0, pose.y, pose.z), scale(pose.k), rotateX(-pose.tip), translate(-f.x, -f.y));
}

/** Exactly where the flat selected spine is at rest: raised and grown about its foot, as the row's spine is. */
export function inRowPose(flat: FlatRise): RowPose {
  return { y: -flat.raise, z: 0, k: 1 + flat.grow, tip: 0 };
}

/**
 * A pose as the row book's outer element carries it: inside the follow box, which rises and grows
 * as its flat spine does (the selected spine's rise at rest while it is out; less, and pushed
 * aside, once the row moves on). Composed with the flat rise at rest it is `pose` again.
 */
export function relativeToFlat(pose: RowPose, flat: FlatRise): RowPose {
  const k0 = 1 + flat.grow;
  return { y: (pose.y + flat.raise) / k0, z: pose.z / k0, k: pose.k / k0, tip: pose.tip };
}

/** The book's corners in the row's own coordinates. */
export function inRow(b: BookBox, pose: RowPose, dx = 0): Vec3[] {
  const m = bookMatrix(b, pose, dx);
  return corners(b).map((p) => apply(m, p));
}

/** Its extent along the row (px; the row's own coordinates): the slide and the tip never change it but for its growth. */
export function rowExtent(b: BookBox, pose: RowPose): { left: number; right: number } {
  const xs = inRow(b, pose).map((p) => p.x);
  return { left: Math.min(...xs), right: Math.max(...xs) };
}

/** Its nearest point behind the row's plane (px; 0 or more: clear of the row, nothing of it among its neighbours). */
export function backZ(b: BookBox, pose: RowPose): number {
  return Math.min(...inRow(b, pose).map((p) => p.z));
}

/** Where the book shows in the row's box (px), through the shelf's turn and the camera. */
export function projectedBounds(v: ShelfView, b: BookBox, pose: RowPose): { left: number; top: number; right: number; bottom: number } {
  const m = mul(viewMatrix(v), bookMatrix(b, pose));
  const ps = corners(b).map((p) => apply(m, p));
  return {
    left: Math.min(...ps.map((p) => p.x)),
    top: Math.min(...ps.map((p) => p.y)),
    right: Math.max(...ps.map((p) => p.x)),
    bottom: Math.max(...ps.map((p) => p.y)),
  };
}

/** The room the pulled-out book has, in the row's box (px): from the row's top to the screen's bottom edge. */
export interface Room {
  top: number;
  bottom: number;
}

/**
 * Out of the row at rest: slid `pull` of its depth towards the reader (just clear of the row at
 * 1, whatever its growth), tipped `tilt`, raised and grown as the flat spine is. Where the camera
 * makes it come out bigger than the room (above the row's top or below the screen's edge), it is
 * lifted off the plank as far as its foot needs, then made smaller about its foot until both the
 * slid pose (before it tips: its tallest) and the tipped one fit. Returns both: `slid` is where
 * the first stage ends.
 */
export function fitOut(v: ShelfView, b: BookBox, flat: FlatRise, look: BookLook, room: Room): { slid: RowPose; out: RowPose } {
  const k0 = 1 + flat.grow;
  const at = (k: number) => {
    const slid: RowPose = { y: -flat.raise, z: Math.max(0, look.pull) * k * b.depth, k, tip: 0 };
    const lowest = (lift: number) =>
      Math.max(projectedBounds(v, b, { ...slid, y: slid.y - lift }).bottom, projectedBounds(v, b, { ...slid, y: slid.y - lift, tip: look.tilt }).bottom);
    // Lifted where its bottom would show below the room (a few rounds: the lift changes the camera's growth a little).
    let lift = 0;
    for (let i = 0; i < 4; i++) {
      const low = lowest(lift);
      if (low <= room.bottom + 0.25) break;
      const per = Math.max(0.1, (low - lowest(lift + 10)) / 10);
      lift += (low - room.bottom) / per;
    }
    const s: RowPose = { ...slid, y: slid.y - lift };
    return { slid: s, out: { ...s, tip: look.tilt } };
  };
  const fits = (p: { slid: RowPose; out: RowPose }) => Math.min(projectedBounds(v, b, p.slid).top, projectedBounds(v, b, p.out).top) >= room.top - 0.25;
  const whole = at(k0);
  if (fits(whole)) return whole;
  let lo = k0 * 0.3;
  let hi = k0;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(at(mid))) lo = mid;
    else hi = mid;
  }
  return at(lo);
}

/** The second stage's delay (ms): it starts once `1 − overlap` of the first stage's time has gone. */
export function overlapDelay(firstMs: number, overlap: number): number {
  return Math.max(0, firstMs * (1 - Math.min(1, Math.max(0, overlap))));
}

/** The two stages' times (theme.css), and whether the book slides at all (Tilt only: it only tips). */
export interface PullTiming {
  slideMs: number;
  tipMs: number;
  overlap: number;
  /** Its faces but the spine fade in over this much of the way out (ms; --duration-crossfade). */
  fadeMs: number;
  slides: boolean;
}

/** The whole way out (ms): the slide, then the tip starting `overlap` before the slide ends (only the tip without the slide). */
export function pullMs(t: PullTiming): number {
  return t.slides ? overlapDelay(t.slideMs, t.overlap) + t.tipMs : t.tipMs;
}

/**
 * How far along each stage a book `w` of the way out is (0–1 each), as if the way out were
 * played `w` of its time: the slide first, the tip starting once `1 − overlap` of the slide has
 * gone (so going back it tips back first, then slides in), and how much its faces but the spine
 * show (they fade in as it sets off: in the row, the cover would show above shorter neighbours).
 */
export function pullStages(w: number, t: PullTiming): { slide: number; tip: number; faces: number } {
  const u = Math.min(1, Math.max(0, Number.isFinite(w) ? w : 0));
  const at = u * pullMs(t);
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const tipFrom = t.slides ? overlapDelay(t.slideMs, t.overlap) : 0;
  return {
    slide: t.slides ? clamp(at / Math.max(1, t.slideMs)) : 0,
    tip: clamp((at - tipFrom) / Math.max(1, t.tipMs)),
    faces: u >= 1 ? 1 : clamp(at / Math.max(1, t.fadeMs)),
  };
}

/**
 * The row book's pose in its follow box (which rises and grows as its flat spine does now) part
 * way out: the slide `slide` of the way from its flat spine to `slid` (fitOut's, made relative to
 * the flat rise at rest, `flat`), the tip `tip` of `out`'s. At 0, 0 exactly its flat spine.
 */
export function pulledPose(slid: RowPose, out: RowPose, flat: FlatRise, slide: number, tip: number): RowPose {
  const r = relativeToFlat(slid, flat);
  const s = Math.min(1, Math.max(0, slide));
  return { y: r.y * s, z: r.z * s, k: 1 + (r.k - 1) * s, tip: out.tip * Math.min(1, Math.max(0, tip)) };
}

/**
 * The focus view's copy of the book, in a box at the row's place on screen with the row's camera:
 * its outer element carries the shelf's turn and the move (origin at the box's top left), its
 * inner one the book's own turn and tip about its foot. Any two flights interpolate part by part.
 */
export interface Flight {
  /** The shelf's turn (degrees): the row's at first, none once square to the screen. */
  angle: number;
  /** The foot's place from the row's axis (px), towards the reader too. */
  bx: number;
  by: number;
  bz: number;
  k: number;
  /** The book's own turn (degrees; −90: its front cover square to the screen) and tip (its top towards the reader). */
  turn: number;
  tip: number;
}

/** The flight's outer and inner matrices together (in the row's box, before the camera). */
export function flightMatrix(v: ShelfView, b: BookBox, f: Flight): Mat4 {
  const c = axisOf(v);
  const foot = footOf(b);
  return chain(translate(c.x, c.y), rotateY(f.angle), translate(f.bx, f.by, f.bz), scale(f.k), rotateY(f.turn), rotateX(-f.tip), translate(-foot.x, -foot.y));
}

/** The flight's start: exactly the row's book at `pose`, `dx` px along the row from where it came out. */
export function flightFromRow(v: ShelfView, b: BookBox, pose: RowPose, dx = 0): Flight {
  const c = axisOf(v);
  const foot = footOf(b);
  return {
    angle: v.angle,
    bx: b.left + dx + foot.x - c.x,
    by: b.top + foot.y + pose.y - c.y,
    bz: pose.z,
    k: pose.k,
    turn: 0,
    tip: pose.tip,
  };
}

/** A box on screen (px). */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Square to the screen with the front cover over `target` (the focus view's cover, in the row's
 * box): the shelf's turn undone, the book turned a quarter so its cover faces the reader, at
 * least `bz` towards the reader (never back towards the row) and as much more as keeps its
 * thickness in front of the row's plane, grown so that the camera shows the cover at the
 * target's height, its bottom left corner on the target's.
 */
export function flightExpanded(v: ShelfView, b: BookBox, target: Rect, bz: number): Flight {
  const P = v.perspective;
  const c = axisOf(v);
  const o = eyeOf(v);
  const w = b.width;
  const h = b.height > 0 ? b.height : 1;
  const T = target.height;
  // The cover's plane is at Z = z + k·w/2; the camera shows it s = P / (P − Z) times, and s·k·h = T.
  let z = Math.max(0, bz);
  let k = T / h;
  for (let i = 0; i < 4; i++) {
    k = P > 0 ? (T * (P - z)) / (P * h + (T * w) / 2) : T / h;
    z = Math.max(bz, (k * w) / 2);
  }
  const Z = z + (k * w) / 2;
  const s = P > 0 && P > Z ? P / (P - Z) : 1;
  return {
    angle: 0,
    bx: o.x + (target.left - o.x) / s - c.x,
    by: o.y + (target.top + target.height - o.y) / s - c.y,
    bz: z,
    k,
    turn: -90,
    tip: 0,
  };
}

/** A flight part way, the book's own turn and tip `lag` of the way behind the move (each eased by `ease`, as CSS would). */
export function flightAt(from: Flight, to: Flight, t: number, lag: number, ease: (u: number) => number = (u) => u): Flight {
  const l = Math.min(0.9, Math.max(0, lag));
  const outer = ease(Math.min(1, Math.max(0, t)));
  const inner = ease(Math.min(1, Math.max(0, (t - l) / (1 - l))));
  const mix = (a: number, z: number, u: number) => a + (z - a) * u;
  return {
    angle: mix(from.angle, to.angle, outer),
    bx: mix(from.bx, to.bx, outer),
    by: mix(from.by, to.by, outer),
    bz: mix(from.bz, to.bz, outer),
    k: mix(from.k, to.k, outer),
    turn: mix(from.turn, to.turn, inner),
    tip: mix(from.tip, to.tip, inner),
  };
}

/** The flight's nearest point behind the row's plane (as the row stands, turned `v.angle`), px; 0 or more: in front of it. */
export function flightBackZ(v: ShelfView, b: BookBox, f: Flight): number {
  const c = axisOf(v);
  const toRow = mul(chain(translate(c.x, c.y), rotateY(-v.angle), translate(-c.x, -c.y)), flightMatrix(v, b, f));
  return Math.min(...corners(b).map((p) => apply(toRow, p).z));
}

const n = (v: number, digits = 2) => (Number.isFinite(v) ? Number(v.toFixed(digits)) : 0);

/** The row book's outer element: the slide, the rise and the growth (about its foot). */
export function slideTransform(p: RowPose): string {
  const k = n(p.k, 4);
  return `translate3d(0px, ${n(p.y)}px, ${n(p.z)}px) scale3d(${k}, ${k}, ${k})`;
}

/** The row book's inner element: the tip (about its foot). */
export function tipTransform(p: RowPose): string {
  return `rotateX(${n(-p.tip)}deg)`;
}

/**
 * The row book's shadow on the plank (in its track, row px): a flat box under the book's
 * footprint as it stands at `pose` (its width and depth grown `k`, its spine `z` towards the
 * reader), turned to lie flat about its bottom edge at the foot line; the lift never moves it
 * (a lifted book's shadow stays on the plank). A book moved `dx` px along the row at rest (a
 * neighbour pushed aside) and standing `back` px further back has its shadow there too. CSS
 * spreads it past the footprint.
 */
export function shadowPlace(b: BookBox, pose: RowPose, dx = 0, back = 0): { left: number; top: number; width: number; height: number; transform: string } {
  const k = Math.max(0, pose.k);
  const width = b.width * k;
  const depth = b.depth * k;
  return {
    left: n(b.left + dx + b.width / 2 - width / 2),
    top: n(b.top + b.height - depth),
    width: n(width),
    height: n(depth),
    transform: `translate3d(0px, 0px, ${n(pose.z - back)}px) rotateX(90deg)`,
  };
}

/** The foot as a transform origin. */
export function footOrigin(b: BookBox): string {
  return `${n(b.width / 2)}px ${n(b.height)}px 0px`;
}

/** The focus view's copy: its outer transform (origin at its box's top left: the box is at the row's top left). */
export function flightOuterTransform(v: ShelfView, b: BookBox, f: Flight): string {
  const c = axisOf(v);
  const foot = footOf(b);
  const k = n(f.k, 4);
  return `translate3d(${n(c.x)}px, ${n(c.y)}px, 0px) rotateY(${n(f.angle)}deg) translate3d(${n(f.bx)}px, ${n(f.by)}px, ${n(f.bz)}px) scale3d(${k}, ${k}, ${k}) translate3d(${n(-foot.x)}px, ${n(-foot.y)}px, 0px)`;
}

/** Its inner transform (origin at the foot). */
export function flightInnerTransform(f: Flight): string {
  return `rotateY(${n(f.turn)}deg) rotateX(${n(-f.tip)}deg)`;
}
