import { memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import type { ShelfPalette } from './spinePaint';
import { strings } from '../../strings';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { knownAspect, readLength, readVaryTokens } from './book3dTokens';
import { bookDepth } from './book3d';
import { readPalette, spinePaintOf } from './spinePaint';
import {
  falloffWeight,
  fractionalIndex,
  gapPush,
  glideStep,
  layerWindow,
  leanKept,
  nearestIndex,
  pushAt,
  scrollLeftFor,
  SETTLE_MS,
  slipcaseWidthScale,
  spacedMoves,
  spineHeightScale,
  spineWidthScale,
  stepIndex,
  type Spaced,
} from './spineLayout';
import { backShift, leanAngle, NO_VARY, varyOf, type Vary } from './spineVary';

/** One book (or set) as the spine row shows it. */
export interface SpineBook {
  key: string;
  /** Picks the placeholder colour when this device doesn't know the cover's own (the ISBN; a set's id). */
  seed: string;
  /** Its page count when the row opened: its thickness (missing or null: from its ISBN). */
  pages?: number | null;
  title: string;
  coverUrl: string | null;
  /** The reader's confirmed reads, and whether a read waits for a grown-up's check. */
  count: number;
  waiting: boolean;
  /** A box set or series: a slipcase as thick as its books, with its progress on it. */
  set: { books: number; progress: string } | null;
  /** What's stamped under the row from this book on (the grown-ups' Bookstack: the month; `now`: this one). */
  stamp?: { text: string; now: boolean; books: number };
  /** The option's name for screen readers (title and read state). */
  label: string;
}

interface SpineRowProps {
  books: readonly SpineBook[];
  /** The selected book (committed once the row settles). */
  selected: number;
  onSelect: (index: number) => void;
  /** Raise the spines near the middle as the row moves (off: only the selected one, once it settles). */
  falloff: boolean;
  label: string;
  /** The row has started to move (the reader's scroll, a glide). */
  onMove?: () => void;
  /** The row has come to rest with spine `index` in the middle (and when it opens). */
  onRest?: (index: number) => void;
  /** Every scroll position the row takes (px): the pulled-out book follows it while it goes back. */
  onTrack?: (scrollLeft: number) => void;
  /** The spines' rise, growth and push have just been written (the 3D books' follow boxes copy them, and they move with the row). */
  onLift?: () => void;
  /** Enter or Space on the row, or a tap on the selected spine at rest: open spine `index`'s book. */
  onOpen?: (index: number) => void;
  /** The 3D books' layer (SpineBook3D's BookLayer): a sibling of the scroller in the row's 3D space, turned with the shelf. */
  books3d?: ReactNode;
  /** Up and Down go to the shelf above or below (the two-tier shelf) instead of the previous or next spine. */
  onUpDown?: (key: 'ArrowUp' | 'ArrowDown') => void;
  /** Filled with what the shelf asks of the row (SpineRowHandle). */
  handle?: RefObject<SpineRowHandle | null>;
  /** Each book a little different (spineVary.ts): set back, a wider gap, a lean. Off by default. */
  vary?: boolean;
  /** The row is the angled shelf's (a book set back shows along the row; the room's ends move with it). */
  angled?: boolean;
  /** The developer bar's shelf angle (degrees; null: the token's): a new one measures the row again. */
  angle?: number | null;
}

/** What the shelf can ask the row. */
export interface SpineRowHandle {
  /**
   * Spine `index`'s book's box in the row's own coordinates (px from the scroller's box, at the
   * scroll position now: its layout box, which never moves within the row; a book with a wider
   * gap is thinner than its spine's box), or null. Never a screen box: the angled shelf turns the
   * row in 3D.
   */
  spineBox: (index: number) => { left: number; top: number; width: number; height: number } | null;
  /** How far spine `index`'s book is moved along the row at rest (px: the gap's push and the spacing). */
  offset: (index: number) => number;
  /** How far back spine `index`'s book sits (px; the variation's). */
  back: (index: number) => number;
  /** Select spine `index` and glide it to the middle (a tap on a 3D neighbour). */
  goTo: (index: number) => void;
  /** The row (.spine-row: its box is the shelf's, the camera's and the 3D books' layer's). */
  row: () => HTMLElement | null;
  /** The selected spine's rise at rest (px) and growth (a share). */
  rise: () => { raise: number; grow: number };
  /** The scroll position now (px). */
  scrollLeft: () => number;
  /** The row's listbox (focus goes back there). */
  listbox: () => HTMLElement | null;
  /**
   * Hides these spines' flat books (3D books stand in for them) and shows every other one again.
   * Written straight to the books (opacity), never through React: it changes as the row moves.
   */
  setAway: (indexes: readonly number[]) => void;
  /** Whether the row is moving (from a scroll, a tap or a key until it has come to rest). */
  moving: () => boolean;
  /** Where the row's middle is now, in spines along it (fractionalIndex of the scroll position, never a target). */
  position: () => number;
  /** The first and last spine any part of which is on screen now, through the shelf's turn and camera ([0, -1]: none). */
  onScreen: () => [number, number];
}

/** One book's variation as the row draws it (px and degrees). */
interface Drawn {
  /** Along the row, for how far back it sits (the flat row's stand-in for depth), and that depth. */
  bx: number;
  back: number;
  side: -1 | 1;
  /** Its lean, at most (0: upright). */
  lean: number;
}

/** A book's place as the row moves: along the row and its share of the raise. */
interface At {
  offset: number;
  weight: number;
}

const STILL: At = { offset: 0, weight: 0 };

/** What the row measured: each book's place and size along the row, and the raise, growth and gaps (from the tokens). */
interface Measured {
  /** Each book's left edge and centre along the row (px, the scroller's content), width and height. */
  lefts: number[];
  centres: number[];
  widths: number[];
  heights: number[];
  /** Each spine's book (inside the spine: the spine itself keeps still, its box never changes). */
  books: HTMLElement[];
  raise: number;
  grow: number;
  /** The gap that opens either side of the middle spine, and the row's own gap between spines (px). */
  gap: number;
  rowGap: number;
  /** The least space between two neighbours, however they move (px). */
  clear: number;
  drawn: Drawn[];
  /** Each book's transform at rest away from the middle (its variation only; '' for none), and its 3D book's. */
  base: string[];
  baseFollow: string[];
  /** Where the shelf (the room's plank and wall) starts and ends along the row (px, the scroller's content). */
  start: number;
  end: number;
  /** Where each moved book is at the last lift. */
  at: Map<number, Spaced>;
}

/** The least space between two neighbours: this share of the row's own gap (the rest lets a long push run out). */
const CLEAR_SHARE = 0.25;
/** A glide whose last frame the browser didn't take (iOS rubber-banding at an end) goes on for at most this many more frames. */
const GLIDE_RETRIES = 20;
/** After coming to rest, a scroll this small (px) this soon (ms) with no finger or wheel is the end's bounce settling, not the reader. */
const RESIDUE_PX = 4;
const RESIDUE_MS = 800;
/** The room's vars (placeEnds): the clip's offset, the wood's in it, the near end's. */
const ROOM_VARS = ['--spine-clip-x', '--spine-wood-x', '--spine-end-x'] as const;

/** The row gliding to a scroll position (px), a frame at a time. */
interface Glide {
  raf: number;
  shown: number;
  target: number;
  last: number;
  /** Frames gone on past the end because the browser kept the row elsewhere. */
  retries: number;
}

/**
 * The spine shelf's row (prototype, #/dev/shelf; docs/layout.md): every book's spine standing on
 * one plank, scrolling sideways. The spine in the middle is the selected book; it is raised and
 * enlarged, the nearest FALLOFF_RANGE each side less so, and its neighbours move aside to open a
 * small gap either side of it (gapShare: whole for the nearest, fading over the next few). All of
 * it is a transform, written straight to the spines' books a frame at a time: on the book inside
 * each spine, never the spine, whose box never changes.
 *
 * Coming to rest is the Bookstack camera's (camera.ts): the finger and the browser's own fling
 * move the row, and once it has been still for SETTLE_MS (Chrome 103 and Safari 15.4 have no
 * scrollend) it glides onto the nearest spine with the camera's ease (glideStep), and that book is
 * selected. No CSS scroll snap: a mandatory snap put every scroll position the glide set straight
 * back on a spine (Chrome 103), and it would end a fling with the browser's own curve instead. A
 * touch, a mouse button or the wheel stops a glide; the row settles again when it is let go. A tap
 * on a spine and the arrow keys (and Home / End) glide the same way, and select at once. Which
 * spine is in the middle is a binary search over the measured centres. Reduced motion: no glide
 * (the row jumps), and only the selected spine is raised. A listbox: the selected spine is its
 * active descendant.
 *
 * However they grow and move, no two books ever overlap (spacedMoves): the 3D books standing in
 * for them (SpineShelf: the selected one at rest, the books either side of the middle as the row
 * moves) are never wider than their flat books, so they never meet. With the variation
 * (spineVary.ts) each book is a little different: set back, a wider gap, a lean (none near the
 * middle: its books stand straight to come out). Each book's 3D stand-in's
 * transform is on it too (data-follow: the same, but really set back, and leaning only as far as
 * the real boxes' room allows: the Real 3D row has no stand-in shift for a set-back).
 *
 * On the angled shelf the room's plank and wall end a little past the first and last book: their
 * wood moves with the row a frame at a time (transforms only), clipped at the shelf's ends, and
 * the near end's end face moves with it.
 *
 * An end of the row can bounce (iOS rubber-banding): a glide whose frame the browser didn't take
 * goes on from where the row is, and a bounce settling after the row has come to rest is put back
 * quietly instead of moving the row again.
 */
export function SpineRow({ books, selected, onSelect, falloff, label, onMove, onRest, onTrack, onLift, onOpen, books3d, onUpDown, handle, vary = false, angled = false, angle = null }: SpineRowProps) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const room = useRef<HTMLSpanElement>(null);
  const measured = useRef<Measured>({
    lefts: [],
    centres: [],
    widths: [],
    heights: [],
    books: [],
    raise: 0,
    grow: 0,
    gap: 0,
    rowGap: 0,
    clear: 0,
    drawn: [],
    base: [],
    baseFollow: [],
    start: 0,
    end: 0,
    at: new Map(),
  });
  const lifted = useRef<Map<number, HTMLElement>>(new Map());
  /** The flat books hidden now (setAway), by index. */
  const hidden = useRef<Map<number, HTMLElement>>(new Map());
  /** The books that are layers now (a window round the middle, while the rise follows the row). */
  const layered = useRef<Map<number, HTMLElement>>(new Map());
  const frame = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Where a key press or a tap asked the row to go (the next key steps on from there). */
  const target = useRef<number | null>(null);
  /** From a scroll event (or a tap, a key) until the row has come to rest. */
  const moving = useRef(false);
  const glide = useRef<Glide | null>(null);
  /** The scroll position the glide set last: its own scroll event isn't the reader's. */
  const ownLeft = useRef<number | null>(null);
  /** A finger on the row: it doesn't settle under the finger. */
  const touching = useRef(false);
  /** Where and when the row came to rest last, and when the wheel last moved it (a bounce settling isn't the reader). */
  const rested = useRef<{ left: number; at: number }>({ left: 0, at: -Infinity });
  const wheelAt = useRef(-Infinity);
  const residue = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Whether the room's near end face shows (it is within the row). */
  const endShown = useRef(false);
  const reduced = useReducedMotion();
  const [palette] = useState(readPalette);
  const [varyTokens] = useState(readVaryTokens);
  const varied = vary && !reduced;
  const varies = useMemo(() => books.map((b) => (varied ? varyOf(b.key, varyTokens) : NO_VARY)), [books, varied, varyTokens]);
  const idBase = useId();
  /** The spine the row is coming to rest on (the one committed last). */
  const aim = useRef(selected);
  const latest = useRef({
    onMove,
    onRest,
    onTrack,
    onLift,
    onOpen,
    selected,
    onSelect,
    falloff,
    reduced,
    count: books.length,
    books,
    varies,
    angled,
  });
  useLayoutEffect(() => {
    latest.current = {
      onMove,
      onRest,
      onTrack,
      onLift,
      onOpen,
      selected,
      onSelect,
      falloff,
      reduced,
      count: books.length,
      books,
      varies,
      angled,
    };
  });

  /**
   * Moves the spines near `position` (in spines along the row): raised and grown by their weight,
   * aside by their share of the gap's push, spaced so none overlap; and puts back the rest that were
   * moved (to their variation).
   */
  const lift = useCallback((position: number) => {
    const m = measured.current;
    const { books: bodies, widths, lefts, grow, gap, rowGap } = m;
    const { falloff: fall, reduced: still } = latest.current;
    const follow = fall && !still;
    const push = pushAt(position, widths, gap, rowGap, grow, follow ? falloffWeight(1) : 0);
    const list = position < 0 ? [] : spacedMoves(position, bodies.length, follow, push, grow, lefts, widths, m.clear);
    const at = new Map(list.map((x) => [x.index, x]));
    const where = (j: number): At => at.get(j) ?? STILL;
    const next = new Map<number, HTMLElement>();
    for (const { index, weight } of list) {
      const el = bodies[index];
      if (!el) continue;
      draw(el, poseOf(m, index, where, position));
      const z = String(1 + Math.round(weight * 10));
      if (el.style.zIndex !== z) el.style.zIndex = z;
      next.set(index, el);
    }
    // A leaning book's box beside a moved one leans only as far as the room left now (its lean was
    // worked out with that neighbour at rest): the Real 3D row's boxes would meet. Its flat spine
    // stays as it was (flat spines drawn over each other do no harm).
    for (const { index } of list) {
      for (const j of [index - 1, index + 1]) {
        if (at.has(j) || next.has(j) || !(m.drawn[j]?.lean > 0)) continue;
        const el = bodies[j];
        if (!el) continue;
        draw(el, { flat: m.base[j] ?? '', follow: poseOf(m, j, where, position).follow });
        next.set(j, el);
      }
    }
    for (const [index, el] of lifted.current) {
      if (next.has(index)) continue;
      draw(el, { flat: m.base[index] ?? '', follow: m.baseFollow[index] ?? '' });
      el.style.zIndex = '';
    }
    lifted.current = next;
    m.at = at;
    latest.current.onLift?.();
  }, []);

  /**
   * The room's wood at the shelf's ends for scroll position `left` (px): each plane's wood clipped
   * at the near end and starting at the far end, and the near end's face (shown only within the row).
   */
  /** The room's vars as last written (placeEnds). */
  const roomVars = useRef<string[]>([]);
  const placeEnds = useCallback((left: number) => {
    const el = room.current;
    const sc = scroller.current;
    if (!el || !sc) return;
    const m = measured.current;
    const width = sc.clientWidth;
    const start = m.start - left;
    const end = m.end - left;
    const clip = Math.min(end, width) - width;
    const shown = end <= width + 0.5 && m.end > m.start;
    // Written only when they change, and the end held still while it is out of sight: away from
    // the shelf's ends nothing is written at all (each write restyles the room: the tablet AVD's
    // frames were twice as slow with the planes moving as with them still).
    const values = [`${clip.toFixed(1)}px`, `${(Math.max(start, 0) - clip).toFixed(1)}px`, `${Math.min(end, width + 1).toFixed(1)}px`];
    ROOM_VARS.forEach((name, i) => {
      if (roomVars.current[i] === values[i]) return;
      roomVars.current[i] = values[i];
      el.style.setProperty(name, values[i]);
    });
    if (shown !== endShown.current) {
      endShown.current = shown;
      el.classList.toggle('spine-row__room--end', shown);
    }
  }, []);

  /**
   * Makes the books within LAYER_REACH of spine `around` layers ahead of the rise (will-change), and
   * the others not; -1 for none. Without it Chrome drew each rising book again at every new size, a
   * frame at a time (slow frames on the tablet AVD); with every book a layer, 500 books are 500 layers.
   */
  const layer = useCallback((around: number) => {
    const { books: bodies } = measured.current;
    const [from, to] = around < 0 ? [0, -1] : layerWindow(around, bodies.length);
    for (const [index, el] of layered.current) {
      if (index >= from && index <= to && bodies[index] === el) continue;
      el.style.willChange = '';
      layered.current.delete(index);
    }
    for (let index = from; index <= to; index++) {
      const el = bodies[index];
      if (!el || layered.current.has(index)) continue;
      el.style.willChange = 'transform';
      layered.current.set(index, el);
    }
  }, []);

  /** The middle of the row, along it (px from the row's start). */
  const middle = () => {
    const el = scroller.current;
    return el ? el.scrollLeft + el.clientWidth / 2 : 0;
  };

  /** The raise and the gap at rest: round the selected spine, at whole spines. */
  const liftAtRest = useCallback(
    (index: number) => {
      const { falloff: fall, reduced: still } = latest.current;
      lift(index);
      // Layers ready for the next move only where the rise follows the row.
      layer(fall && !still ? index : -1);
    },
    [lift, layer],
  );

  const measure = useCallback(() => {
    const el = scroller.current;
    const p = probe.current;
    const box = root.current;
    if (!el || !p || !box) return;
    const spines = [...el.querySelectorAll<HTMLElement>('.spine')];
    const bodies = spines.map((spine) => spine.firstElementChild as HTMLElement);
    const look = getComputedStyle(p);
    const lefts = spines.map((spine, i) => spine.offsetLeft + bodies[i].offsetLeft);
    const widths = bodies.map((body) => body.offsetWidth);
    const heights = bodies.map((body) => body.offsetHeight);
    const rowGap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const { books: all, varies: vs, angled: turned } = latest.current;
    const angle = parseFloat(getComputedStyle(box).getPropertyValue('--spine-shelf-angle')) || 0;
    const { leanLeast, leanMost } = varyTokens;
    const m: Measured = {
      books: bodies,
      lefts,
      centres: lefts.map((left, i) => left + widths[i] / 2),
      widths,
      heights,
      raise: p.offsetWidth,
      grow: p.offsetHeight / 100,
      gap: parseFloat(look.marginLeft) || 0,
      rowGap,
      clear: Math.max(0.25, rowGap * CLEAR_SHARE),
      // How far back each book sits (px of its depth), and where that shows along the flat row.
      drawn: vs.map((v, i) => {
        const back = v.back * bookDepth(heights[i] ?? 0, knownAspect(all[i]?.coverUrl ?? null));
        return { bx: turned ? backShift(back, angle) : 0, back, side: v.side, lean: 0 };
      }),
      base: [],
      baseFollow: [],
      start: 0,
      end: 0,
      at: new Map(),
    };
    // Each lean as far as it would like, kept off its neighbour as they stand at rest.
    m.drawn.forEach((d, i) => {
      const v = vs[i];
      if (!v?.leans) return;
      const want = leanLeast + (leanMost - leanLeast) * v.lean;
      const j = i + d.side;
      const roomPx = j >= 0 && j < widths.length ? (m.centres[j] + m.drawn[j].bx - (d.side * widths[j]) / 2 - (m.centres[i] + d.bx + (d.side * widths[i]) / 2)) * d.side - m.clear : Infinity;
      const contact = j >= 0 && j < heights.length ? Math.min(heights[i], heights[j]) : heights[i];
      d.lean = leanAngle(roomPx, contact, leanLeast, want);
    });
    for (let i = 0; i < bodies.length; i++) {
      const pose = poseOf(m, i, () => STILL, null);
      m.base.push(pose.flat);
      m.baseFollow.push(pose.follow);
    }
    // The shelf's ends: a margin past the first and last book, and past anything the first or last
    // book ever reaches as the row moves (grown, pushed aside, set back).
    const n = bodies.length;
    if (n > 0) {
      const margin = readLength(box, '--spine-shelf-end-margin', 24);
      let least = lefts[0] + Math.min(0, m.drawn[0].bx);
      let most = lefts[n - 1] + widths[n - 1] + Math.max(0, m.drawn[n - 1].bx);
      const push = gapPush(m.gap, rowGap, m.grow, Math.max(...widths), Math.max(...widths), 1);
      for (let position = 0; position <= Math.min(n - 1, 4); position += 0.125) {
        for (const end of [0, n - 1]) {
          const at = end === 0 ? position : n - 1 - position;
          const x = spacedMoves(at, n, true, push, m.grow, lefts, widths, m.clear).find((s) => s.index === end);
          if (!x) continue;
          const half = (widths[end] * (1 + m.grow * x.weight)) / 2;
          if (end === 0) least = Math.min(least, m.centres[0] + x.offset + Math.min(0, m.drawn[0].bx) - half);
          else most = Math.max(most, m.centres[n - 1] + x.offset + Math.max(0, m.drawn[n - 1].bx) + half);
        }
      }
      m.start = Math.min(lefts[0] - margin, least - margin / 2);
      m.end = Math.max(lefts[n - 1] + widths[n - 1] + margin, most + margin / 2);
    }
    measured.current = m;
    const kept = new Map<number, HTMLElement>();
    for (const [index, body] of lifted.current) if (bodies[index] === body) kept.set(index, body);
    lifted.current = kept;
    // Every book at its variation, but those the row has moved (the next lift redraws them).
    bodies.forEach((body, i) => {
      if (!kept.has(i)) draw(body, { flat: m.base[i], follow: m.baseFollow[i] });
    });
    placeEnds(el.scrollLeft);
  }, [varyTokens, placeEnds]);

  const stopGlide = useCallback(() => {
    const g = glide.current;
    if (!g) return;
    cancelAnimationFrame(g.raf);
    glide.current = null;
    ownLeft.current = null;
  }, []);

  /** Come to rest: nothing moving, and where a tap or a key asked is reached. */
  const rest = useCallback(() => {
    const was = moving.current;
    moving.current = false;
    target.current = null;
    rested.current = { left: scroller.current?.scrollLeft ?? 0, at: performance.now() };
    if (was) latest.current.onRest?.(aim.current);
  }, []);

  /** The row starts to move (once per move). */
  const startMoving = useCallback(() => {
    if (moving.current) return;
    moving.current = true;
    latest.current.onMove?.();
  }, []);

  /**
   * Glides the row to scroll position `left` (px) with the Bookstack camera's ease, a frame at a
   * time; a glide on its way just takes the new target (a key held down). Reduced motion: at once.
   */
  const glideTo = useCallback(
    (left: number) => {
      const el = scroller.current;
      if (!el) return;
      if (latest.current.reduced) {
        stopGlide();
        el.scrollLeft = left;
        rest();
        return;
      }
      if (glide.current) {
        glide.current.target = left;
        return;
      }
      if (Math.abs(el.scrollLeft - left) < 0.5) {
        rest();
        return;
      }
      const g: Glide = { raf: 0, shown: el.scrollLeft, target: left, last: 0, retries: 0 };
      glide.current = g;
      startMoving();
      const tick = (now: number) => {
        if (glide.current !== g) return;
        const dt = g.last ? now - g.last : 1000 / 60;
        g.last = now;
        const next = glideStep(g.shown, g.target, dt, latest.current.reduced);
        g.shown = next.shown;
        el.scrollLeft = next.shown;
        ownLeft.current = el.scrollLeft;
        latest.current.onTrack?.(el.scrollLeft);
        placeEnds(el.scrollLeft);
        const { falloff: fall, reduced: still } = latest.current;
        if (fall && !still) {
          const position = fractionalIndex(measured.current.centres, next.shown + el.clientWidth / 2);
          layer(Math.round(position));
          lift(position);
        }
        if (next.done) {
          // The browser kept the row elsewhere (an end still bouncing on iOS): go on from there, a while.
          if (Math.abs(el.scrollLeft - g.target) > 1.5 && g.retries < GLIDE_RETRIES) {
            g.retries += 1;
            g.shown = el.scrollLeft;
            g.raf = requestAnimationFrame(tick);
            return;
          }
          glide.current = null;
          rest();
          return;
        }
        g.raf = requestAnimationFrame(tick);
      };
      g.raf = requestAnimationFrame(tick);
    },
    [stopGlide, rest, startMoving, layer, lift, placeEnds],
  );

  /** Puts spine `index` in the middle: at once, or gliding (a tap, a key, coming to rest). */
  const centreOn = useCallback(
    (index: number, smooth: boolean) => {
      const el = scroller.current;
      const centre = measured.current.centres[index];
      if (!el || centre === undefined) return;
      const left = scrollLeftFor(centre, el.clientWidth, el.scrollWidth - el.clientWidth);
      if (smooth) glideTo(left);
      else {
        stopGlide();
        el.scrollLeft = left;
        // Its scroll event is the row's own, not the reader's.
        ownLeft.current = el.scrollLeft;
        placeEnds(el.scrollLeft);
      }
    },
    [glideTo, stopGlide, placeEnds],
  );

  /** Selects spine `index`, the raise and gap round it at rest (they follow the row while it glides). */
  const commit = useCallback(
    (index: number) => {
      if (index < 0) return;
      aim.current = index;
      const { falloff: fall, reduced: still, selected: current, onSelect: select } = latest.current;
      if (!fall || still) liftAtRest(index);
      else lift(index);
      if (index !== current) select(index);
    },
    [lift, liftAtRest],
  );

  /** The row has been still for SETTLE_MS: select the spine nearest the middle and glide it there (not under a finger). */
  const settleNow = useCallback(() => {
    if (touching.current || glide.current) return;
    const index = nearestIndex(measured.current.centres, middle());
    if (index < 0) {
      rest();
      return;
    }
    commit(index);
    centreOn(index, true);
  }, [commit, centreOn, rest]);

  // Measure before the first paint and after every change of the books (a read, a book returned):
  // the selected book in the middle. Only then: a selection the row committed itself is where the
  // row is going, and moving it there at once would cut short its glide or a fling.
  useLayoutEffect(() => {
    measure();
    const index = Math.min(latest.current.selected, books.length - 1);
    if (moving.current) {
      // A glide on its way goes on to the selected book where it now stands.
      if (glide.current && index >= 0) centreOn(index, true);
      return;
    }
    // (No scroll snap puts it back: a book gone or added moves the row's spines under the middle.)
    if (index >= 0 && target.current === null) centreOn(index, false);
    liftAtRest(index);
    aim.current = index;
    if (index >= 0) latest.current.onRest?.(index);
  }, [books, measure, centreOn, liftAtRest]);

  // The rise at rest on the selected book, and again when the falloff or reduced motion changes.
  useLayoutEffect(() => {
    if (!moving.current) liftAtRest(selected);
  }, [selected, falloff, reduced, liftAtRest]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const settleSoon = () => {
      clearTimeout(settle.current);
      settle.current = setTimeout(settleNow, SETTLE_MS);
    };
    const onScroll = () => {
      latest.current.onTrack?.(el.scrollLeft);
      placeEnds(el.scrollLeft);
      // The glide's own scroll (it moves the spines itself), up to its last frame's.
      if (ownLeft.current !== null && Math.abs(el.scrollLeft - ownLeft.current) < 1.5) {
        if (!glide.current) ownLeft.current = null;
        return;
      }
      // Just after coming to rest, a small scroll with no finger or wheel is an end's bounce settling
      // (iOS): the row stays at rest, and is put back where it rested once it stops.
      const now = performance.now();
      const was = rested.current;
      if (!touching.current && !moving.current && !glide.current && now - was.at < RESIDUE_MS && now - wheelAt.current > RESIDUE_MS && Math.abs(el.scrollLeft - was.left) < RESIDUE_PX) {
        clearTimeout(residue.current);
        residue.current = setTimeout(() => {
          if (moving.current || touching.current || Math.abs(el.scrollLeft - was.left) < 0.5) return;
          el.scrollLeft = was.left;
          ownLeft.current = el.scrollLeft;
          latest.current.onTrack?.(el.scrollLeft);
          placeEnds(el.scrollLeft);
        }, SETTLE_MS);
        return;
      }
      clearTimeout(residue.current);
      stopGlide();
      startMoving();
      if (!frame.current) {
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          const { falloff: fall, reduced: still, count } = latest.current;
          if (!fall || still) return;
          const position = fractionalIndex(measured.current.centres, middle());
          if (count === 0) return;
          layer(Math.round(position));
          lift(position);
        });
      }
      settleSoon();
    };
    // A finger down stops a glide and holds the row; let go, it settles (unless a fling scrolls on).
    const onTouchStart = () => {
      touching.current = true;
      target.current = null;
      stopGlide();
      clearTimeout(settle.current);
    };
    const onTouchEnd = (event: TouchEvent) => {
      touching.current = event.touches.length > 0;
      if (!touching.current) settleSoon();
    };
    // The wheel (a trackpad) takes the row over too; its scroll settles as any other.
    const onWheel = () => {
      wheelAt.current = performance.now();
      target.current = null;
      stopGlide();
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: true });
    // A new size (a turn, a resized window): measure again and keep the selected book in the middle.
    const observer = new ResizeObserver(() => {
      measure();
      centreOn(latest.current.selected, false);
      liftAtRest(latest.current.selected);
    });
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
      observer.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      clearTimeout(settle.current);
      clearTimeout(residue.current);
      stopGlide();
    };
  }, [settleNow, stopGlide, startMoving, lift, layer, liftAtRest, measure, centreOn, placeEnds]);

  // The room's planes (spineShelf.css) are sized from the row's height, which the side layout sets.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const write = () => el.style.setProperty('--spine-row-h', `${el.clientHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The variation switched on or off, or the shelf angled or turned another way (the developer
  // bar): the books' widths and places change, so measure again, the selected book in the middle.
  const lookKey = `${varied}|${angled}|${angle ?? ''}`;
  const lastLook = useRef(lookKey);
  useLayoutEffect(() => {
    if (lastLook.current === lookKey) return;
    lastLook.current = lookKey;
    measure();
    if (moving.current) return;
    centreOn(latest.current.selected, false);
    liftAtRest(latest.current.selected);
  }, [lookKey, measure, centreOn, liftAtRest]);

  /** A tap or a key: select spine `index` at once and glide it to the middle. */
  const goTo = useCallback(
    (index: number) => {
      clearTimeout(settle.current);
      target.current = index;
      commit(index);
      centreOn(index, true);
    },
    [commit, centreOn],
  );

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const spine = (event.target as HTMLElement).closest<HTMLElement>('.spine');
    const index = spine ? Number(spine.dataset.index) : NaN;
    if (!Number.isInteger(index)) return;
    if (index === selected && !moving.current) {
      onOpen?.(index);
      return;
    }
    goTo(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && onOpen && selected >= 0 && !event.repeat) {
      event.preventDefault();
      onOpen(selected);
      return;
    }
    if (onUpDown && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      if (!event.repeat) onUpDown(event.key);
      return;
    }
    const next = stepIndex(target.current ?? selected, event.key, books.length);
    if (next === null) return;
    event.preventDefault();
    goTo(next);
  };

  useImperativeHandle(
    handle,
    () => ({
      spineBox: (index: number) => {
        const body = measured.current.books[index];
        const spine = body?.parentElement;
        const el = scroller.current;
        if (!body || !spine || !el) return null;
        return { left: spine.offsetLeft + body.offsetLeft - el.scrollLeft, top: spine.offsetTop + body.offsetTop, width: body.offsetWidth, height: body.offsetHeight };
      },
      offset: (index: number) => measured.current.at.get(index)?.offset ?? 0,
      back: (index: number) => measured.current.drawn[index]?.back ?? 0,
      goTo,
      row: () => root.current,
      rise: () => ({ raise: measured.current.raise, grow: measured.current.grow }),
      scrollLeft: () => scroller.current?.scrollLeft ?? 0,
      listbox: () => scroller.current,
      setAway: (indexes: readonly number[]) => {
        const bodies = measured.current.books;
        const next = new Map<number, HTMLElement>();
        for (const i of indexes) {
          const el = bodies[i];
          if (el) next.set(i, el);
        }
        for (const [i, el] of hidden.current) if (next.get(i) !== el && el.style.opacity !== '') el.style.opacity = '';
        for (const el of next.values()) if (el.style.opacity !== '0') el.style.opacity = '0';
        hidden.current = next;
      },
      moving: () => moving.current,
      position: () => fractionalIndex(measured.current.centres, middle()),
      onScreen: () => {
        const m = measured.current;
        const bodies = m.books;
        const el = root.current;
        if (!el || bodies.length === 0) return [0, -1];
        const { left, right } = el.getBoundingClientRect();
        // Out from the middle each way while the books are on screen and still in order: past the
        // camera's horizon on the turned shelf a book's box on screen is no use (it can wrap round).
        const mid = Math.max(0, Math.min(bodies.length - 1, Math.round(fractionalIndex(m.centres, middle()))));
        const at = (i: number) => bodies[i].getBoundingClientRect();
        let from = mid;
        let edge = at(mid).left;
        while (from > 0) {
          const r = at(from - 1);
          if (r.right <= left || r.left > edge) break;
          edge = r.left;
          from -= 1;
        }
        let to = mid;
        edge = at(mid).left;
        while (to < bodies.length - 1) {
          const r = at(to + 1);
          if (r.left >= right || r.left < edge) break;
          edge = r.left;
          to += 1;
        }
        return [from, to];
      },
    }),
    [goTo],
  );

  const optionId = (index: number) => `${idBase}-spine-${index}`;
  return (
    <div ref={root} className="spine-row">
      <span ref={probe} className="spine-row__probe" aria-hidden="true" />
      {/* The plank and the wall the angled row stands on and against (only the angled shelf shows them),
          their wood ending at the shelf's ends, and the near end's face. */}
      <span ref={room} className="spine-row__room" aria-hidden="true">
        <span className="spine-room__wall">
          <RoomWood />
        </span>
        <span className="spine-room__plank">
          <RoomWood />
        </span>
        <span className="spine-room__edge">
          <RoomWood />
        </span>
        <span className="spine-room__end spine-room__end--wall" />
        <span className="spine-room__end spine-room__end--plank" />
      </span>
      <div
        ref={scroller}
        className={`spine-row__scroller${!falloff && !reduced ? ' spine-row__scroller--ease' : ''}`}
        role="listbox"
        aria-label={label}
        aria-orientation="horizontal"
        aria-activedescendant={selected >= 0 ? optionId(selected) : undefined}
        tabIndex={0}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          // A mouse button takes over from a glide (a finger: onTouchStart); let go, the row settles.
          if (event.pointerType === 'touch') return;
          target.current = null;
          stopGlide();
          clearTimeout(settle.current);
          settle.current = setTimeout(settleNow, SETTLE_MS);
        }}
      >
        <span className="spine-row__end" aria-hidden="true" />
        {books.map((book, index) => (
          <Spine key={book.key} book={book} index={index} id={optionId(index)} selected={index === selected} palette={palette} vary={varies[index]} />
        ))}
        <span className="spine-row__end" aria-hidden="true" />
      </div>
      {books3d}
    </div>
  );
}

const NO_DRAWN: Drawn = { bx: 0, back: 0, side: 1, lean: 0 };

/**
 * Book `i`'s transform (and its 3D stand-in's) at `at(i)`, its neighbours at theirs: moved and
 * raised, grown about its foot, with its variation: set back (along the flat row) and leaning
 * into its gap as far as the room beside it allows, less of it near the middle (`position`;
 * null: at rest, away from it).
 */
function poseOf(m: Measured, i: number, at: (j: number) => At, position: number | null): { flat: string; follow: string } {
  const d = m.drawn[i] ?? NO_DRAWN;
  const { offset, weight } = at(i);
  const k = 1 + m.grow * weight;
  const y = -m.raise * weight;
  let lean = 0;
  /** The follow box's lean: as the flat book's, in the room the real boxes have (no stand-in shift for a set-back). */
  let realLean = 0;
  if (d.lean > 0) {
    const keep = position === null ? 1 : leanKept(i - position);
    if (keep > 0) {
      const j = i + d.side;
      let roomPx = Infinity;
      let contact = m.heights[i] * k;
      if (j >= 0 && j < m.widths.length) {
        const o = at(j);
        const kj = 1 + m.grow * o.weight;
        const mine = m.centres[i] + offset + d.bx + (d.side * k * m.widths[i]) / 2;
        const theirs = m.centres[j] + o.offset + (m.drawn[j]?.bx ?? 0) - (d.side * kj * m.widths[j]) / 2;
        roomPx = (theirs - mine) * d.side - m.clear;
        contact = Math.min(contact, m.heights[j] * kj);
      }
      lean = Math.min(d.lean * keep, leanAngle(roomPx, contact, 0, d.lean));
      if (j >= 0 && j < m.widths.length) {
        const o = at(j);
        const kj = 1 + m.grow * o.weight;
        const mine = m.centres[i] + offset + (d.side * k * m.widths[i]) / 2;
        const theirs = m.centres[j] + o.offset - (d.side * kj * m.widths[j]) / 2;
        // Two books leaning towards each other share the room between them.
        const share = (m.drawn[j]?.lean ?? 0) > 0 && m.drawn[j].side === -d.side ? 2 : 1;
        realLean = Math.min(lean, leanAngle(((theirs - mine) * d.side - m.clear) / share, contact, 0, d.lean));
      } else realLean = lean;
    }
  }
  const x = offset + d.bx;
  const corner = (d.side * k * (m.widths[i] ?? 0)) / 2;
  const tilt = lean > 0.01 ? `translate(${corner.toFixed(2)}px, 0px) rotate(${(d.side * lean).toFixed(3)}deg) translate(${(-corner).toFixed(2)}px, 0px) ` : '';
  const moved = x !== 0 || y !== 0 || weight > 0 || tilt !== '';
  const flat = moved ? `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) ${tilt}scale(${k.toFixed(4)})` : '';
  const kk = k.toFixed(4);
  const realTilt = realLean > 0.01 ? `translate(${corner.toFixed(2)}px, 0px) rotate(${(d.side * realLean).toFixed(3)}deg) translate(${(-corner).toFixed(2)}px, 0px) ` : '';
  const follow = `translate3d(${offset.toFixed(2)}px, ${y.toFixed(2)}px, ${(-d.back).toFixed(2)}px) ${realTilt}scale3d(${kk}, ${kk}, ${kk})`;
  return { flat, follow };
}

/** Writes a book's transform (and its 3D stand-in's), only where it changed. */
function draw(el: HTMLElement, pose: { flat: string; follow: string }) {
  if (el.style.transform !== pose.flat) el.style.transform = pose.flat;
  if (el.dataset.follow !== pose.follow) el.dataset.follow = pose.follow;
}


/** A plane's wood (the room's plank, its front edge, the wall): clipped at the shelf's near end, starting at its far end (SpineRow places both). */
function RoomWood() {
  return (
    <span className="spine-room__clip">
      <span className="spine-room__wood" />
    </span>
  );
}

const Spine = memo(function Spine({ book, index, id, selected, palette, vary }: { book: SpineBook; index: number; id: string; selected: boolean; palette: ShelfPalette; vary: Vary }) {
  const style = {
    '--spine-w': book.set ? slipcaseWidthScale(book.set.books) : spineWidthScale(book.seed, book.pages),
    '--spine-h': book.set ? 1 : spineHeightScale(book.key),
    // A wider gap: the book drawn thinner in its box, to the other side (the box never changes).
    ...(vary.slack > 0 && { '--spine-slack': vary.slack.toFixed(3), '--spine-slack-start': vary.side < 0 ? 1 : 0 }),
  } as CSSProperties;
  const classes = book.set ? 'spine spine--set' : 'spine';
  return (
    <div id={id} className={classes} role="option" aria-selected={selected} aria-label={book.label} data-index={index} style={style}>
      <SpineFace book={book} palette={palette} className="spine__book" />
      {book.stamp && (
        <span className={`spine__stamp month-stamp${book.stamp.now ? ' spine__stamp--now' : ''}`} aria-hidden="true">
          {book.stamp.text}
        </span>
      )}
    </div>
  );
});

/**
 * A spine's face: its colour, the read tick (or a set's badge), the title down it, a set's
 * progress and the waiting mark. The row's spines and the pulled-out 3D book (SpineBook3D) draw
 * the same one.
 */
export function SpineFace({ book, palette, className, children }: { book: SpineBook; palette: ShelfPalette; className: string; children?: ReactNode }) {
  const { fill, ink } = useMemo(() => spinePaintOf(book, palette), [book, palette]);
  return (
    <span className={className} style={{ backgroundColor: fill, color: ink }}>
      {book.set ? (
        <span className="spine__badge set-badge set-badge--inline" aria-hidden="true">
          {strings.collections.setBadge}
        </span>
      ) : (
        book.count > 0 && (
          <span className="spine__read" aria-hidden="true">
            {strings.shelf.readTick}
          </span>
        )
      )}
      <span className="spine__title" aria-hidden="true">
        {book.title}
      </span>
      {book.set && (
        <span className="spine__progress" aria-hidden="true">
          {book.set.progress}
        </span>
      )}
      {book.waiting && (
        <span className="spine__waiting" aria-hidden="true">
          ⏳
        </span>
      )}
      {children}
    </span>
  );
}
