import { describe, expect, it } from 'vitest';
import {
  bookDepth,
  DEPTH_ASPECT,
  expandedPose,
  eyePoint,
  fitPulled,
  inRowPose,
  onPlank,
  pivotAt,
  pivotOrigin,
  placePoint,
  poseTransform,
  projectedTop,
  pulledPose,
  type BookGeometry,
} from '../book3d';

const g: BookGeometry = {
  left: 400,
  top: 200,
  width: 44,
  height: 240,
  depth: 160,
  pivot: 44,
};
const flat = { raise: 28, grow: 0.21 };

const place = placePoint;

describe('bookDepth', () => {
  it('is the height times the cover shape, kept within bounds', () => {
    expect(bookDepth(240, 0.66)).toBeCloseTo(158.4);
    expect(bookDepth(240, 0.1)).toBeCloseTo(240 * DEPTH_ASPECT[0]);
    expect(bookDepth(240, 9)).toBeCloseTo(240 * DEPTH_ASPECT[1]);
    expect(bookDepth(240, Number.NaN)).toBe(240);
    expect(bookDepth(-5, 0.7)).toBe(0);
  });
});

describe('pivotAt', () => {
  it('is a share of the width, on the spine', () => {
    expect(pivotAt(44, 1)).toBe(44);
    expect(pivotAt(44, 0.5)).toBe(22);
    expect(pivotAt(44, 3)).toBe(44);
    expect(pivotAt(44, -1)).toBe(0);
    expect(pivotAt(44, Number.NaN)).toBe(44);
  });
});

describe('inRowPose', () => {
  it('puts the book exactly where the raised flat spine is (grown about its bottom middle, raised)', () => {
    const pose = inRowPose(g, flat);
    const k = 1 + flat.grow;
    const cx = g.left + g.width / 2;
    const bottom = g.top + g.height;
    // The flat spine: scaled about its bottom middle, moved up by the raise.
    const topLeft = place(pose, g, { x: 0, y: 0, z: 0 });
    expect(topLeft.x).toBeCloseTo(cx - (g.width / 2) * k);
    expect(topLeft.y).toBeCloseTo(bottom - g.height * k - flat.raise);
    const bottomRight = place(pose, g, { x: g.width, y: g.height, z: 0 });
    expect(bottomRight.x).toBeCloseTo(cx + (g.width / 2) * k);
    expect(bottomRight.y).toBeCloseTo(bottom - flat.raise);
    expect(topLeft.z).toBeCloseTo(0);
  });

  it('holds for any pivot', () => {
    const mid = { ...g, pivot: 10 };
    const pose = inRowPose(mid, flat);
    const topLeft = place(pose, mid, { x: 0, y: 0, z: 0 });
    expect(topLeft.x).toBeCloseTo(g.left + g.width / 2 - (g.width / 2) * (1 + flat.grow));
  });
});

describe('pulledPose', () => {
  it('comes forward a share of its depth and turns so the cover faces partly towards the reader', () => {
    const pose = pulledPose(g, flat, { turn: 30, pull: 0.5, tip: -6 });
    expect(pose.z).toBe(80);
    expect(pose.turn).toBe(-30);
    expect(pose.tip).toBe(-6);
    // The cover's far edge (z = -depth at the spine's right edge) swings out to the right and comes nearer.
    const far = place({ ...pose, tip: 0 }, g, {
      x: g.width,
      y: g.height,
      z: -g.depth,
    });
    const near = place({ ...pose, tip: 0 }, g, {
      x: g.width,
      y: g.height,
      z: 0,
    });
    expect(far.x).toBeGreaterThan(near.x);
    expect(near.z).toBeCloseTo(80 * (1 + flat.grow));
  });
});

describe('expandedPose', () => {
  it('lays the front cover square over the target, in the screen plane', () => {
    const target = { left: 120, top: 60, width: 160 * 1.5, height: 360 };
    const pose = expandedPose(g, target);
    expect(pose.k).toBeCloseTo(1.5);
    // The cover's corners: (width, y, 0 .. -depth).
    const nearTop = place(pose, g, { x: g.width, y: 0, z: 0 });
    const farBottom = place(pose, g, { x: g.width, y: g.height, z: -g.depth });
    expect(nearTop.x).toBeCloseTo(target.left);
    expect(nearTop.y).toBeCloseTo(target.top);
    expect(farBottom.x).toBeCloseTo(target.left + target.width);
    expect(farBottom.y).toBeCloseTo(target.top + target.height);
    expect(nearTop.z).toBeCloseTo(0);
    expect(farBottom.z).toBeCloseTo(0);
  });

  it('does so for a pivot in the middle of the spine too', () => {
    const mid = { ...g, pivot: 22 };
    const target = { left: 50, top: 40, width: 160, height: 240 };
    const pose = expandedPose(mid, target);
    const corner = place(pose, mid, { x: mid.width, y: 0, z: 0 });
    expect(corner.x).toBeCloseTo(50);
    expect(corner.y).toBeCloseTo(40);
    expect(corner.z).toBeCloseTo(0);
  });
});

describe('poseTransform', () => {
  it('always lists the same functions, so any two poses transition', () => {
    const fn = (s: string) => s.replace(/\([^)]*\)/g, '()');
    const a = poseTransform(inRowPose(g, flat));
    const b = poseTransform(pulledPose(g, flat, { turn: 30, pull: 0.5, tip: -6 }));
    const c = poseTransform(expandedPose(g, { left: 0, top: 0, width: 100, height: 150 }));
    expect(fn(a)).toBe('translate3d() scale3d() translateZ() rotateY() rotateX()');
    expect(fn(b)).toBe(fn(a));
    expect(fn(c)).toBe(fn(a));
  });

  it('writes no NaN', () => {
    expect(
      poseTransform({
        x: Number.NaN,
        y: 1,
        k: Number.POSITIVE_INFINITY,
        z: 0,
        turn: 0,
        tip: 0,
      }),
    ).not.toMatch(/NaN|Infinity/);
  });
});

describe('pivotOrigin and eyePoint', () => {
  it('puts the origin on the bottom edge at the pivot', () => {
    expect(pivotOrigin(g)).toBe('44px 240px 0px');
  });

  it('puts the camera over the middle of the book, above its raised top', () => {
    const eye = eyePoint(g, flat, 96);
    expect(eye.x).toBe(g.left + g.width / 2);
    expect(eye.y).toBeCloseTo(g.top + g.height - g.height * 1.21 - 28 - 96);
  });
});

describe('onPlank', () => {
  it('keeps the foot at the pivot where the raised spine stands, through the camera', () => {
    const look = { turn: 30, pull: 0.5, tip: 0 };
    const eye = eyePoint(g, flat, 96);
    const P = 960;
    const pose = onPlank(pulledPose(g, flat, look), g, flat, eye, P);
    const foot = place(pose, g, { x: g.width, y: g.height, z: 0 });
    // The camera: scaled about the eye by P / (P - z).
    const s = P / (P - foot.z);
    expect(eye.x + (foot.x - eye.x) * s).toBeCloseTo(g.left + g.width / 2 + (g.width / 2) * (1 + flat.grow));
    expect(eye.y + (foot.y - eye.y) * s).toBeCloseTo(g.top + g.height - flat.raise);
  });

  it('leaves a pose in the row alone', () => {
    const pose = inRowPose(g, flat);
    expect(onPlank(pose, g, flat, { x: 0, y: 0 }, 960)).toEqual(pose);
  });
});

describe('fitPulled', () => {
  const look = { turn: 30, pull: 0.5, tip: -6 };
  const eye = eyePoint(g, flat, 96);

  it('leaves a book that fits as it is (on the plank)', () => {
    const pose = pulledPose(g, flat, look);
    expect(fitPulled(pose, g, flat, eye, 960, -1000)).toEqual(onPlank(pose, g, flat, eye, 960));
  });

  it('makes a book that would rise above the room smaller about its foot, its top just inside', () => {
    const pose = pulledPose(g, flat, look);
    const roomTop = g.top - 10;
    expect(projectedTop(onPlank(pose, g, flat, eye, 960), g, eye, 960)).toBeLessThan(roomTop);
    const fitted = fitPulled(pose, g, flat, eye, 960, roomTop);
    expect(fitted.k).toBeLessThan(pose.k);
    expect(projectedTop(fitted, g, eye, 960)).toBeGreaterThanOrEqual(roomTop - 0.01);
    expect(projectedTop(fitted, g, eye, 960)).toBeLessThan(roomTop + 1);
    // Its foot is still where the raised spine's is.
    const foot = placePoint(fitted, g, { x: g.width, y: g.height, z: 0 });
    const s = 960 / (960 - foot.z);
    expect(eye.y + (foot.y - eye.y) * s).toBeCloseTo(g.top + g.height - flat.raise);
  });
});
