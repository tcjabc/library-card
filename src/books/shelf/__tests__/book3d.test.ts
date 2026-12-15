import { describe, expect, it } from 'vitest';
import {
  apply,
  backZ,
  bookDepth,
  bookMatrix,
  chain,
  corners,
  fitOut,
  flightAt,
  flightBackZ,
  flightExpanded,
  flightFromRow,
  flightInnerTransform,
  flightMatrix,
  flightOuterTransform,
  inRowPose,
  overlapDelay,
  perspective,
  projectedBounds,
  relativeToFlat,
  rotateX,
  rotateY,
  rowExtent,
  scale,
  shadowPlace,
  shelfMatrix,
  slideTransform,
  tipTransform,
  translate,
  viewMatrix,
  type BookBox,
  type RowPose,
  type ShelfView,
} from '../book3d';

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

// The tablet at 1280×620: the row 1000 × 536, the selected spine in its middle.
const view: ShelfView = { width: 1000, height: 536, angle: -30, perspective: 1600, eyeY: 190 };
const book: BookBox = { left: 476, top: 120, width: 48, height: 380, depth: 260 };
const flat = { raise: 28, grow: 0.21 };
const room = { top: 0, bottom: 548 };

describe('CSS conventions', () => {
  it('rotateY(+) takes the right-hand side away, rotateX(+) the top away (y down, z towards the reader)', () => {
    close(apply(rotateY(30), { x: 1, y: 0, z: 0 }).z, -0.5);
    close(apply(rotateX(30), { x: 0, y: -1, z: 0 }).z, -0.5);
  });

  it('perspective makes nearer points bigger about its origin, and leaves the origin plane alone', () => {
    const m = perspective(1000, { x: 0, y: 0 });
    close(apply(m, { x: 100, y: 0, z: 0 }).x, 100);
    close(apply(m, { x: 100, y: 0, z: 500 }).x, 200);
  });

  it('the shelf at a negative angle brings its right-hand end nearer and leaves the axis where it is', () => {
    const m = shelfMatrix(view);
    expect(apply(m, { x: 1000, y: 0, z: 0 }).z).toBeGreaterThan(0);
    expect(apply(m, { x: 0, y: 0, z: 0 }).z).toBeLessThan(0);
    const axis = apply(viewMatrix(view), { x: 500, y: 300, z: 0 });
    close(axis.x, 500);
    close(axis.y, 300);
  });
});

describe('bookDepth', () => {
  it('is the height times the cover shape, kept within DEPTH_ASPECT', () => {
    expect(bookDepth(300, 2 / 3)).toBeCloseTo(200);
    expect(bookDepth(300, 0.1)).toBeCloseTo(135);
    expect(bookDepth(300, 5)).toBeCloseTo(480);
    expect(bookDepth(300, NaN)).toBeCloseTo(300);
  });
});

describe('the row poses', () => {
  it('in the row the book is exactly the raised flat spine: grown about the middle of its foot, raised', () => {
    const m = bookMatrix(book, inRowPose(flat));
    const foot = apply(m, { x: 24, y: 380, z: 0 });
    close(foot.x, 500);
    close(foot.y, 500 - 28);
    close(apply(m, { x: 0, y: 380, z: 0 }).x, 500 - 24 * 1.21);
    close(apply(m, { x: 24, y: 0, z: 0 }).y, 500 - 28 - 380 * 1.21);
  });

  it('out of the row: just clear of it at pull 1 (nothing behind the row plane), tipped, within the room', () => {
    const { slid, out } = fitOut(view, book, flat, { pull: 1, tilt: 30 }, room);
    expect(slid.tip).toBe(0);
    expect(out.tip).toBe(30);
    expect(backZ(book, slid)).toBeGreaterThanOrEqual(-1e-6);
    expect(backZ(book, out)).toBeGreaterThanOrEqual(-1e-6);
    for (const p of [slid, out]) {
      const r = projectedBounds(view, book, p);
      expect(r.top).toBeGreaterThanOrEqual(room.top - 0.5);
      expect(r.bottom).toBeLessThanOrEqual(room.bottom + 0.5);
    }
    expect(out.k).toBeLessThanOrEqual(1 + flat.grow);
  });

  it('never leaves its own slot: the slide and the tip keep its extent along the row inside the raised spine', () => {
    const rest = inRowPose(flat);
    const slot = rowExtent(book, rest);
    const { slid, out } = fitOut(view, book, flat, { pull: 1, tilt: 30 }, room);
    // Every moment of both stages, overlapping: a straight mix of the two poses (each is one CSS transform).
    for (let t = 0; t <= 1.0001; t += 0.05) {
      for (const [a, b] of [
        [rest, slid],
        [slid, out],
      ] as const) {
        const p: RowPose = { y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, k: a.k + (b.k - a.k) * t, tip: a.tip + (b.tip - a.tip) * t };
        const e = rowExtent(book, p);
        expect(e.left).toBeGreaterThanOrEqual(slot.left - 1e-6);
        expect(e.right).toBeLessThanOrEqual(slot.right + 1e-6);
      }
    }
  });

  it('tilt only: no slide, just the tip', () => {
    const { slid, out } = fitOut(view, book, flat, { pull: 0, tilt: 30 }, room);
    expect(slid.z).toBe(0);
    expect(out.z).toBe(0);
    expect(out.tip).toBe(30);
  });

  it('a short room makes the book smaller about its foot, never taller than the room', () => {
    const tight = { top: 0, bottom: 400 };
    const short: BookBox = { ...book, top: 60, height: 300, depth: 220 };
    const { slid, out } = fitOut(view, short, flat, { pull: 1, tilt: 30 }, tight);
    expect(out.k).toBeLessThan(1 + flat.grow);
    expect(projectedBounds(view, short, slid).top).toBeGreaterThanOrEqual(-0.5);
    expect(projectedBounds(view, short, out).bottom).toBeLessThanOrEqual(400.5);
  });

  it('writes the two elements’ transforms (the slide and growth, then the tip)', () => {
    expect(slideTransform({ y: -28, z: 120.456, k: 1.21, tip: 30 })).toBe('translate3d(0px, -28px, 120.46px) scale3d(1.21, 1.21, 1.21)');
    expect(tipTransform({ y: 0, z: 0, k: 1, tip: 30 })).toBe('rotateX(-30deg)');
  });

  it('the second stage waits for all but the overlap of the first', () => {
    expect(overlapDelay(400, 0.35)).toBeCloseTo(260);
    expect(overlapDelay(400, 2)).toBe(0);
    expect(overlapDelay(400, -1)).toBe(400);
  });
});

describe('the flight into the focus view', () => {
  const { out } = fitOut(view, book, flat, { pull: 1, tilt: 30 }, room);
  const start = flightFromRow(view, book, out);
  const target = { left: 260, top: 40, width: 300, height: 440 };
  const end = flightExpanded(view, { ...book, depth: 300 }, target, start.bz);

  it('starts exactly where the row’s book is', () => {
    const row = chain(viewMatrix(view), bookMatrix(book, out));
    const copy = chain(perspective(view.perspective, { x: 500, y: 190 }), flightMatrix(view, book, start));
    for (const p of corners(book)) {
      const a = apply(row, p);
      const b = apply(copy, p);
      close(a.x, b.x, 1e-6);
      close(a.y, b.y, 1e-6);
    }
  });

  it('lands with its front cover square to the screen on the target, at the target’s size', () => {
    const b = { ...book, depth: 300 };
    const m = chain(perspective(view.perspective, { x: 500, y: 190 }), flightMatrix(view, b, end));
    // The front cover's corners: the spine's right edge, out to the depth.
    const bl = apply(m, { x: 48, y: 380, z: 0 });
    const tr = apply(m, { x: 48, y: 0, z: -300 });
    close(bl.x, 260, 1e-6);
    close(bl.y, 480, 1e-6);
    close(tr.y, 40, 1e-6);
    close(tr.x, 260 + 440 * (300 / 380), 1e-6);
  });

  it('never goes back behind the row’s plane on the way (it moves first, then turns)', () => {
    for (let t = 0; t <= 1.0001; t += 0.02) expect(flightBackZ(view, book, flightAt(start, end, t, 0.25))).toBeGreaterThanOrEqual(-0.5);
  });

  it('writes the same functions in every pose (so any two transition part by part)', () => {
    const shape = (s: string) => s.replace(/-?[\d.]+/g, '#');
    expect(shape(flightOuterTransform(view, book, start))).toBe(shape(flightOuterTransform(view, book, end)));
    expect(shape(flightInnerTransform(start))).toBe(shape(flightInnerTransform(end)));
    expect(flightOuterTransform(view, book, { ...start, bx: NaN })).not.toContain('NaN');
  });

  it('inside the follow box (the flat rise at rest) the relative pose is the same book', () => {
    const { out } = fitOut(view, book, flat, { pull: 1, tilt: 25 }, { top: 0, bottom: 548 });
    const k0 = 1 + flat.grow;
    const foot = { x: book.width / 2, y: book.height };
    const rel = relativeToFlat(out, flat);
    const followBox = chain(translate(book.left + foot.x, book.top + foot.y), translate(0, -flat.raise), scale(k0), translate(-foot.x, -foot.y));
    const inside = chain(translate(foot.x, foot.y), translate(0, rel.y, rel.z), scale(rel.k), rotateX(-rel.tip), translate(-foot.x, -foot.y));
    const whole = bookMatrix(book, out);
    for (const p of corners(book)) {
      const a = apply(chain(followBox, inside), p);
      const b = apply(whole, p);
      close(a.x, b.x, 1e-6);
      close(a.y, b.y, 1e-6);
      close(a.z, b.z, 1e-6);
    }
    // In the row it is the follow box itself, and out it is never wider than the flat spine.
    expect(relativeToFlat(inRowPose(flat), flat)).toEqual({ y: 0, z: 0, k: 1, tip: 0 });
    expect(rel.k).toBeLessThanOrEqual(1);
  });

  it('translate composes as CSS does (the last function first)', () => {
    close(apply(chain(translate(10, 0), rotateY(90)), { x: 1, y: 0, z: 0 }).x, 10, 1e-9);
  });
});

describe('the pulled-out book\'s shadow (1.47.0)', () => {
  it('lies under the book\'s footprint, grown as the book is, its bottom edge on the foot line, slid with the book', () => {
    const pose: RowPose = { y: -40, z: 300, k: 1.2, tip: 25 };
    const p = shadowPlace(book, pose);
    close(p.width, 48 * 1.2);
    close(p.height, 260 * 1.2);
    // Centred on the foot.
    close(p.left + p.width / 2, book.left + book.width / 2);
    // Its bottom edge at the foot line (the spine's box bottom): the lift and the tip never move it.
    close(p.top + p.height, book.top + book.height);
    expect(p.transform).toBe('translate3d(0px, 0px, 300px) rotateX(90deg)');
    expect(shadowPlace(book, { ...pose, y: 0, tip: 0 })).toEqual(p);
  });

  it('turned up about its bottom edge, it runs from the spine back to the fore-edge', () => {
    // rotateX(90deg) about the bottom edge sends the element's top (its height above that edge) away from the reader.
    close(apply(rotateX(90), { x: 0, y: -100, z: 0 }).z, -100);
    close(apply(rotateX(90), { x: 0, y: -100, z: 0 }).y, 0);
  });
});
