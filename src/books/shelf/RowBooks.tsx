import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { budgetDue, SLOW_FRAME_MS } from '../../staircase/drawBudget';
import { smoothstep } from '../../staircase/eyeGap';
import type { SpinePalette } from '../../staircase/spineFill';
import {
  bookDepth,
  fitOut,
  pulledPose,
  pullMs,
  pullStages,
  shadowPlace,
  slideTransform,
  tipTransform,
  type BookBox,
  type BookLook,
  type FlatRise,
  type PullTiming,
  type Room,
  type RowPose,
  type ShelfView,
} from './book3d';
import { knownAspect, readBookTokens, readSettleMs, type BookTokens } from './book3dTokens';
import { Book3D, BookLayer, BookShadow, BookTrack } from './SpineBook3D';
import { MOTION_BOOKS, motionPulls, realBufferAt } from './spineLayout';
import type { SpineBook, SpineRowHandle } from './SpineRow';

/** A 3D book in the row: which, where it stands, its camera, and where it is all the way out. */
export interface RowBook {
  /** Its own (the layer keeps its element from coming out to going back). */
  id: number;
  key: string;
  index: number;
  /** How far back it stands (px: the variation's). */
  back: number;
  box: BookBox;
  /** Its flat book's rise at rest, as the selected book (the pose out is worked out from it). */
  flat: FlatRise;
  tokens: BookTokens;
  view: ShelfView;
  room: Room;
  look: BookLook;
  /** The row's scroll position when it was measured (its track follows the row from there). */
  scrollLeft: number;
  /** Where the slide ends, and where it is all the way out (book3d.ts: fitOut). */
  slid: RowPose;
  out: RowPose;
}

/** What the shelf asks of the 3D books (SpineRow's calls, passed on). */
export interface RowBooksHandle {
  /** The row has written the spines' rise (a frame of its motion, or at rest). */
  lift: () => void;
  /** The row's scroll position (px): the tracks follow it. */
  track: (scrollLeft: number) => void;
  move: () => void;
  rest: (index: number) => void;
  /** Out of view (the two-tier shelf): every book goes back in; how long that takes (ms). */
  park: () => number;
  /** The book at `index` all the way out at once (the focus view opens on it), and its measures. */
  outNow: (index: number) => RowBook | null;
}

interface RowBooksProps {
  row: RefObject<SpineRowHandle | null>;
  books: readonly SpineBook[];
  palette: SpinePalette;
  selected: number;
  /** Slide then tilt, or Tilt only (no slide). */
  pull: 'slide' | 'tip';
  /** The rise follows the row (Rise): so does the pull. Off (Still): the selected book comes out once the row is at rest. */
  falloff: boolean;
  /** The tier in view and at rest (the two-tier shelf); not: every book goes back in. */
  active: boolean;
  /** The book the focus view has (its own copy flies there): the row's is hidden meanwhile. */
  hiddenKey: string | null;
  /** The developer bar picked a preload window: no slow-device cap (MOTION_BOOKS while moving). */
  fixed: boolean;
  /**
   * The Real 3D row (the developer bar's Books, an experiment; 0: off, flat spines): every book on
   * screen and this many more each side is a real 3D box, only the faces the camera sees.
   */
  real?: number;
  handle: RefObject<RowBooksHandle | null>;
}

let nextId = 1;

/** The way out's weight as shown, eased (a timed way out: it starts and lands softly, as the CSS curve did). */
const eased = (x: number) => smoothstep(x, 0, 1);

/** The pull follows the row (Rise, and 3D books allowed while moving), or is timed. */
const followsRow = (s: { falloff: boolean; motionBooks: number }) => s.falloff && s.motionBooks > 0;

/** A book's two stages' times. */
const timingOf = (b: RowBook): PullTiming => ({ slideMs: b.tokens.slideMs, tipMs: b.tokens.tipMs, overlap: b.tokens.overlap, fadeMs: b.tokens.fadeMs, slides: b.look.pull > 0 });

/** A transform or opacity written only where it changed. */
function put(el: HTMLElement, name: 'transform' | 'opacity' | 'visibility' | 'willChange', value: string) {
  if (el.style[name] !== value) el.style[name] = value;
}

/**
 * The 3D books in the spine shelf's row (docs/layout.md, "The 3D book"): at rest exactly one, the
 * selected book, all the way out (slid out, then tipped). As the row moves, the books either side
 * of the middle come out as far as their place says, a frame at a time (pullWeight: the gap's
 * own curve, 1 in the middle, none a book away): the book in the middle out, the one leaving it
 * tipping back and sliding in, and at rest the selected one is out and every other book is its
 * flat spine. A book at weight 0 has no 3D copy: it stands exactly where its flat spine is at
 * first and last, with only its spine showing, so the swap can't be seen (SpineRow hides the flat
 * one while the 3D one stands in for it).
 *
 * Timed instead (the old way out, `pullMs` long): with Still (the rise only on the selected book,
 * so the book comes out once its rise has eased in, and goes back in as the row moves), when the
 * slow-device cap has stepped down to no 3D books while moving, and coming out on arrival, after
 * a new angle or way out, or when the two-tier shelf brings its tier into view (or parks it).
 *
 * The slow-device cap is the Bookstack's (drawBudget.ts): a second of slow frames while the row
 * moves takes one 3D book off for the visit (MOTION_BOOKS, then the nearest only, then none),
 * never back, unless the developer bar has picked a number.
 */
export function RowBooks({ row, books, palette, selected, pull, falloff, active, hiddenKey, fixed, real = 0, handle }: RowBooksProps) {
  const layer = useRef<HTMLDivElement>(null);
  const [members, setMembers] = useState<RowBook[]>([]);
  const [motionBooks, setMotionBooks] = useState(MOTION_BOOKS);
  /** The Real 3D row's step down on a slow device (realBufferAt): full, fewer books past the edges, flat. */
  const [realStep, setRealStep] = useState(0);
  const buffer = realBufferAt(realStep, real);
  const live = useRef({ row, books, selected, pull, falloff, active, hiddenKey, fixed, motionBooks, members, buffer });
  useLayoutEffect(() => {
    live.current = { row, books, selected, pull, falloff, active, hiddenKey, fixed, motionBooks, members, buffer };
  });
  /** The Real 3D row's books (first and last index): on screen and the buffer each side ([0, -1]: none). */
  const range = useRef<[number, number]>([0, -1]);
  /** The book the row rests on (the selected one: the shelf's state follows a frame or so later). */
  const aim = useRef(selected);
  /** When the selection last changed (Still: the book comes out once its rise has eased in). */
  const selectedAt = useRef(0);
  /**
   * The timed weights: the shelf's gate (arriving, parked) and, when the pull doesn't follow the
   * row, each book's own weight (0–1 of the way out, as time goes), with what each is going to.
   */
  const anim = useRef({ raf: 0, last: 0, gate: 0, gateTo: 0, own: new Map<number, number>(), restAt: 0, delay: 0, rested: false });
  /** The weight each book was shown at last (a switch to timed weights starts from there). */
  const shown = useRef(new Map<number, number>());
  /** The row's box, camera and tokens, read once and kept until the row may have changed (a rest, a new size, the tier in view). */
  const frame = useRef<{ tokens: BookTokens; view: ShelfView; room: Room } | null>(null);
  /** Each cover's shape as its picture has it (by book), once known: a book measured again keeps its depth. */
  const aspects = useRef(new Map<string, number>());

  useEffect(() => {
    if (!live.current.row.current?.moving()) aim.current = selected;
    selectedAt.current = performance.now();
  }, [selected]);

  const frameOf = useCallback(() => {
    if (frame.current) return frame.current;
    const el = live.current.row.current?.row();
    if (!el || el.clientWidth === 0) return null;
    const tokens = readBookTokens(el);
    // The camera's height is the row's own perspective-origin (a share of its height: --spine-shelf-eye).
    const eyeY = parseFloat(getComputedStyle(el).perspectiveOrigin.split(' ')[1] ?? '') || 0;
    const view: ShelfView = { width: el.clientWidth, height: el.clientHeight, angle: tokens.angle, perspective: tokens.perspective, eyeY };
    // From the row's top to the screen's bottom edge (the book may come forward over the plank).
    const room: Room = { top: 0, bottom: window.innerHeight - el.getBoundingClientRect().top };
    frame.current = { tokens, view, room };
    return frame.current;
  }, []);

  /** Book `index` as a 3D book standing in for its flat book (its cover `aspect` wide, if known): where, its camera, where it comes out to. */
  const measure = useCallback(
    (index: number, aspect?: number, id = nextId++): RowBook | null => {
      const h = live.current.row.current;
      const b = live.current.books[index];
      const spine = h?.spineBox(index);
      const f = frameOf();
      if (!h || !b || !spine || spine.width === 0 || !f) return null;
      const box: BookBox = { ...spine, depth: bookDepth(spine.height, aspect ?? aspects.current.get(b.key) ?? knownAspect(b.coverUrl)) };
      // All the way out it is the selected book, risen all the way (in the row the follow box carries whatever rise it has now).
      const flat: FlatRise = h.rise();
      const look: BookLook = { pull: live.current.pull === 'tip' ? 0 : f.tokens.pull, tilt: f.tokens.tilt };
      const { slid, out } = fitOut(f.view, box, flat, look, f.room);
      return { id, key: b.key, index, back: h.back(index), box, flat, tokens: f.tokens, view: f.view, room: f.room, look, scrollLeft: h.scrollLeft(), slid, out };
    },
    [frameOf],
  );

  /** Each book's weight now before the gate: following the row, or the timed ones. */
  const weights = useCallback((): Map<number, number> => {
    const s = live.current;
    const h = live.current.row.current;
    const out = new Map<number, number>();
    const a = anim.current;
    if (followsRow(live.current)) {
      const g = eased(a.gate);
      if (g <= 0) return out;
      if (h?.moving()) {
        for (const p of motionPulls(h.position(), s.books.length, s.motionBooks)) out.set(p.index, Math.min(p.weight, g));
      } else if (aim.current >= 0 && aim.current < s.books.length) out.set(aim.current, g);
      return out;
    }
    for (const [index, w] of a.own) if (w > 0) out.set(index, eased(w));
    return out;
  }, []);

  /**
   * Writes every 3D book's pose a frame at a time (its track, its slide and tip, its faces, its
   * shadow), hides the flat books they stand in for, and asks for the books that should now have
   * a 3D copy (measured once each; a book at weight 0 has none).
   */
  const write = useCallback(() => {
    const L = layer.current;
    const h = live.current.row.current;
    if (!L || !h) return;
    const s = live.current;
    const want = weights();
    // The Real 3D row: the books on screen and the buffer, as real boxes (the rest flat, never drawn).
    const realOn = s.buffer >= 0;
    if (realOn) {
      const [from, to] = h.onScreen();
      range.current = to < from ? [0, -1] : [Math.max(0, from - s.buffer), Math.min(s.books.length - 1, to + s.buffer)];
    } else range.current = [0, -1];
    const [r0, r1] = range.current;
    const inReal = (i: number) => i >= r0 && i <= r1;
    const left = h.scrollLeft();
    // Where the row was for these weights, for the developer checks (beside each book's data-w).
    const at = h.moving() ? h.position().toFixed(3) : String(aim.current);
    if (L.dataset.p !== at) L.dataset.p = at;
    const away: number[] = [];
    const now = new Map<number, number>();
    for (const track of L.querySelectorAll<HTMLElement>('.book3d-track')) {
      const b = s.members.find((m) => m.id === Number(track.dataset.book));
      const book = track.querySelector<HTMLElement>('.book3d');
      const inner = book?.firstElementChild as HTMLElement | null;
      if (!b || !book || !inner) continue;
      const current = s.books[b.index]?.key === b.key;
      const w = current ? (want.get(b.index) ?? 0) : 0;
      put(track, 'transform', `translate3d(${(b.scrollLeft - left).toFixed(1)}px, 0px, 0px)`);
      if (w <= 0 && !(current && inReal(b.index))) {
        // Gone at weight 0: its flat spine, exactly where it stood, shows instead (this frame).
        put(track, 'visibility', 'hidden');
        delete book.dataset.tappable;
        continue;
      }
      if (w <= 0) {
        // A Real 3D row's box in the row: where its flat book is, every face it shows showing, no layer of its own.
        away.push(b.index);
        if (track.dataset.w !== '0.000') track.dataset.w = '0.000';
        put(track, 'visibility', b.key === s.hiddenKey ? 'hidden' : '');
        put(book, 'transform', '');
        put(inner, 'transform', '');
        put(book, 'willChange', 'auto');
        if (book.style.getPropertyValue('--book3d-faces') !== '1') book.style.setProperty('--book3d-faces', '1');
        delete book.dataset.tappable;
        const shadow = track.querySelector<HTMLElement>('.book3d-shadow');
        if (shadow) put(shadow, 'opacity', '0');
        continue;
      }
      now.set(b.index, w);
      away.push(b.index);
      // How far out it is, for the developer checks (docs/layout.md: the intersection proof).
      const wt = w.toFixed(3);
      if (track.dataset.w !== wt) track.dataset.w = wt;
      put(track, 'visibility', b.key === s.hiddenKey ? 'hidden' : '');
      const st = pullStages(w, timingOf(b));
      const pose = pulledPose(b.slid, b.out, b.flat, st.slide, st.tip);
      put(book, 'transform', slideTransform(pose));
      put(inner, 'transform', tipTransform(pose));
      if (realOn) put(book, 'willChange', 'transform');
      // In the Real 3D row every book shows its faces (its neighbours are boxes too, in front of what they hide).
      const faces = realOn ? '1' : st.faces.toFixed(3);
      if (book.style.getPropertyValue('--book3d-faces') !== faces) book.style.setProperty('--book3d-faces', faces);
      // The selected book all the way out at rest opens on a tap (SpineShelf hit-tests the row's taps).
      if (w >= 0.999 && b.index === aim.current && !h.moving()) book.dataset.tappable = '1';
      else delete book.dataset.tappable;
      const shadow = track.querySelector<HTMLElement>('.book3d-shadow');
      if (shadow) {
        // On the plank under the book, sliding with it, and moved along the row as its flat spine is.
        const z = b.slid.z * st.slide - b.back;
        put(shadow, 'transform', `translate3d(${h.offset(b.index).toFixed(2)}px, 0px, ${z.toFixed(2)}px) rotateX(90deg)`);
        put(shadow, 'opacity', faces);
      }
    }
    h.setAway(away);
    shown.current = now;
    // The books that should have a 3D copy now: any new one measured, any at weight 0 let go (the Real 3D row's kept).
    const need = [...want.entries()].filter(([, w]) => w > 0).map(([i]) => i);
    for (let i = r0; i <= r1; i++) if (!want.has(i) || (want.get(i) ?? 0) <= 0) need.push(i);
    const have = s.members.filter((m) => s.books[m.index]?.key === m.key);
    const same = need.length === have.length && need.every((i) => have.some((m) => m.index === i));
    if (same) return;
    const next: RowBook[] = [];
    for (const i of need) {
      const kept = have.find((m) => m.index === i);
      const m = kept ?? measure(i);
      if (m) next.push(m);
    }
    s.members = next;
    setMembers(next);
  }, [weights, measure]);

  /** Runs the timed weights a frame at a time until each has reached where it is going. */
  const animate = useCallback(() => {
    const a = anim.current;
    if (a.raf) return;
    a.last = 0;
    const tick = (t: number) => {
      const dt = a.last ? Math.min(100, t - a.last) : 1000 / 60;
      a.last = t;
      const s = live.current;
      const b = s.members[0];
      const total = b ? pullMs(timingOf(b)) : 600;
      const step = dt / Math.max(1, total);
      let busy = false;
      if (a.gate !== a.gateTo) {
        a.gate = a.gateTo > a.gate ? Math.min(a.gateTo, a.gate + step) : Math.max(a.gateTo, a.gate - step);
        busy = a.gate !== a.gateTo;
      }
      if (!followsRow(live.current)) {
        const h = live.current.row.current;
        const settled = !h?.moving() && s.active && a.rested && t >= a.restAt + a.delay;
        const target = settled ? aim.current : -1;
        if (target >= 0 && !a.own.has(target)) a.own.set(target, 0);
        if (!settled && a.rested && s.active && !h?.moving()) busy = true;
        for (const [index, w] of a.own) {
          const to = index === target ? 1 : 0;
          const next = to > w ? Math.min(1, w + step) : Math.max(0, w - step);
          if (next === 0 && to === 0) a.own.delete(index);
          else a.own.set(index, next);
          if (next !== to) busy = true;
        }
      }
      write();
      a.raf = busy ? requestAnimationFrame(tick) : 0;
    };
    a.raf = requestAnimationFrame(tick);
  }, [write]);

  // The cap stepped down to no 3D books while moving: the timed weights start where the books are.
  const wasFollowing = useRef(falloff);
  useEffect(() => {
    const now = followsRow(live.current);
    if (wasFollowing.current && !now) {
      for (const [index, w] of shown.current) anim.current.own.set(index, w);
      animate();
    }
    wasFollowing.current = now;
  });

  /**
   * Slow frames while the 3D books move with the row (a second of motion) take one off, never back;
   * the Real 3D row steps down first (fewer books past the edges, then flat spines).
   */
  const meter = useRef({ until: 0, raf: 0, last: 0, ms: 0, frames: 0 });
  const watch = useCallback(() => {
    const m = meter.current;
    m.until = performance.now() + 250;
    if (m.raf || live.current.fixed || (live.current.motionBooks <= 0 && live.current.buffer < 0)) return;
    m.last = 0;
    const tick = (t: number) => {
      if (m.last) {
        m.ms += Math.min(100, t - m.last);
        m.frames += 1;
      }
      m.last = t;
      if (budgetDue(m.ms, m.frames)) {
        const average = m.ms / m.frames;
        m.ms = 0;
        m.frames = 0;
        if (average > SLOW_FRAME_MS && !live.current.fixed) {
          if (live.current.buffer >= 0) setRealStep((c) => c + 1);
          else setMotionBooks((c) => Math.max(0, c - 1));
        }
      }
      m.raf = t < m.until ? requestAnimationFrame(tick) : 0;
    };
    m.raf = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    const a = anim.current;
    const m = meter.current;
    return () => {
      cancelAnimationFrame(a.raf);
      cancelAnimationFrame(m.raf);
      a.raf = 0;
      m.raf = 0;
    };
  }, []);

  // Gone (another angle or way out, the panel look): every flat spine shows again.
  useEffect(() => {
    const r = live.current.row;
    return () => r.current?.setAway([]);
  }, []);

  const rest = useCallback(
    (index: number) => {
      const a = anim.current;
      aim.current = index;
      frame.current = null;
      a.rested = true;
      a.restAt = performance.now();
      // Still: the flat rise eases in after the selection; the book comes out once it has.
      a.delay = live.current.falloff ? 0 : Math.max(0, readSettleMs() - (a.restAt - selectedAt.current));
      if (live.current.active) a.gateTo = 1;
      // The selected book measured where it now stands (it may have come out while the row moved).
      const s = live.current;
      const b = s.members.find((m) => m.index === index && s.books[index]?.key === m.key);
      if (b) {
        const again = measure(index, b.box.depth / Math.max(1, b.box.height), b.id);
        if (again) {
          s.members = s.members.map((m) => (m.id === b.id ? again : m));
          setMembers(s.members);
        }
      }
      write();
      animate();
    },
    [measure, write, animate],
  );

  useImperativeHandle(
    handle,
    () => ({
      lift: () => {
        write();
        if (live.current.row.current?.moving() && (followsRow(live.current) || live.current.buffer >= 0)) watch();
      },
      track: (scrollLeft: number) => {
        const L = layer.current;
        if (!L) return;
        for (const track of L.querySelectorAll<HTMLElement>('.book3d-track')) {
          const from = Number(track.dataset.scrollFrom);
          if (Number.isFinite(from)) put(track, 'transform', `translate3d(${(from - scrollLeft).toFixed(1)}px, 0px, 0px)`);
        }
        if (live.current.buffer >= 0) {
          // The Real 3D row: books coming on screen get their boxes, books gone past the buffer lose theirs.
          const h = live.current.row.current;
          const [from, to] = h?.onScreen() ?? [0, -1];
          const [r0, r1] = range.current;
          if (to >= from && (Math.max(0, from - live.current.buffer) !== r0 || Math.min(live.current.books.length - 1, to + live.current.buffer) !== r1)) write();
          if (h?.moving()) watch();
        }
        if (!followsRow(live.current)) {
          // Timed: a book going back that the row has carried past its end is gone at once (nothing clips the layer).
          const s = live.current;
          const gone = s.members.filter((b) => Math.abs(b.scrollLeft - scrollLeft) > b.view.width / 2 - b.box.width);
          for (const b of gone) anim.current.own.delete(b.index);
          if (gone.length > 0) write();
        }
      },
      move: () => {
        if (!followsRow(live.current)) animate();
      },
      rest,
      park: () => {
        const a = anim.current;
        const b = live.current.members[0];
        const total = b ? pullMs(timingOf(b)) : 0;
        a.gateTo = 0;
        const most = followsRow(live.current) ? a.gate : Math.max(0, ...a.own.values());
        animate();
        return most * total;
      },
      outNow: (index: number) => {
        const s = live.current;
        const kept = s.members.find((m) => m.index === index && s.books[index]?.key === m.key);
        frame.current = null;
        const b = measure(index, kept ? kept.box.depth / Math.max(1, kept.box.height) : undefined, kept?.id);
        if (!b) return null;
        const a = anim.current;
        aim.current = index;
        a.gate = 1;
        a.gateTo = 1;
        if (!followsRow(live.current)) a.own.set(index, 1);
        s.members = [b, ...s.members.filter((m) => m.id !== b.id)];
        setMembers(s.members);
        return b;
      },
    }),
    [rest, write, animate, watch, measure],
  );

  // On arrival (a new angle or way out remounts the books) and in view again (the two-tier shelf),
  // at rest: the book comes out. Out of view: SpineShelf parks it.
  useEffect(() => {
    frame.current = null;
    if (active && !live.current.row.current?.moving() && aim.current >= 0) rest(aim.current);
  }, [active, rest]);

  // A new size: every book measured again where its spine now is.
  useEffect(() => {
    const again = () => {
      frame.current = null;
      const s = live.current;
      const next = s.members.map((b) => measure(b.index, b.box.depth / Math.max(1, b.box.height), b.id)).filter((b): b is RowBook => !!b);
      s.members = next;
      setMembers(next);
    };
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [measure]);

  // Each new 3D book posed (and its flat book hidden) before it is first painted.
  useLayoutEffect(() => {
    write();
  }, [members, hiddenKey, write]);

  /**
   * A cover's picture has its shape: the book's depth follows it (measured again where it was).
   * Only a book whose depth really changes, and only that book (by its key): a report that changes
   * nothing sets nothing, so it can never feed itself.
   */
  const onAspect = useCallback(
    (key: string, aspect: number) => {
      aspects.current.set(key, aspect);
      const s = live.current;
      let changed = false;
      const next = s.members.map((m) => {
        if (m.key !== key || Math.abs(bookDepth(m.box.height, aspect) - m.box.depth) <= 0.5) return m;
        const again = measure(m.index, aspect, m.id);
        if (!again || again.key !== key) return m;
        changed = true;
        return { ...again, scrollLeft: m.scrollLeft, box: { ...again.box, left: m.box.left } };
      });
      if (!changed) return;
      s.members = next;
      setMembers(next);
    },
    [measure],
  );

  return (
    <BookLayer layerRef={layer} motionBooks={motionBooks} real={buffer >= 0 ? buffer : undefined}>
      {members.map((b) => {
        const book = books[b.index]?.key === b.key ? books[b.index] : books.find((x) => x.key === b.key);
        if (!book) return null;
        // Only the selected book's sharper cover.
        return <Member key={b.id} member={b} book={book} palette={palette} sharp={b.index === selected} seen={buffer >= 0} onAspect={onAspect} />;
      })}
    </BookLayer>
  );
}

/** One 3D book in the row's layer: drawn again only when it changes (another book coming or going leaves it be). */
const Member = memo(function Member({ member: b, book, palette, sharp, seen, onAspect }: { member: RowBook; book: SpineBook; palette: SpinePalette; sharp: boolean; seen: boolean; onAspect: (key: string, aspect: number) => void }) {
  const key = b.key;
  const told = useCallback((aspect: number) => onAspect(key, aspect), [onAspect, key]);
  return (
    <BookTrack id={b.id} from={b.scrollLeft} index={b.index} box={b.box} shadow={<BookShadow place={shadowPlace(b.box, b.out, 0, 0)} />}>
      <Book3D book={book} palette={palette} box={b.box} place={{ left: 0, top: 0 }} sharp={sharp} seen={seen} onAspect={told} />
    </BookTrack>
  );
});
