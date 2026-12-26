import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import {
  countFrame,
  crownTop,
  FACTORS,
  FOREST_REPEAT,
  groundY,
  hopPath,
  passerPlace,
  passers,
  perchY,
  repeatOffset,
  restingPlace,
  scrollForStep,
  sideOf,
  STEP,
  worldHeight,
  zoomScale,
  type Tier,
} from '../../../journeys/paperScene';
import { FRAME_BREAK_MS } from '../../../journeys/sceneBudget';
import { browserFrameHost, frameSampler } from '../sceneFrames';
import type { PictureName, Pictures } from './pictures';

/**
 * Redwood Tree in cut paper (a proof, #/dev/redwood; docs/journeys.md, "Paper art"). Back to front:
 * the sky and forest (fixed, moved slower than the page), the tree and its floor (in the page, so the
 * browser scrolls them), and what passes in front (fixed, moved faster). Only transforms and opacity
 * change; the pictures' blur and shadows are baked in.
 */

/** How long a hop takes, and the zoom (ms). */
export const HOP_MS = 700;
const ZOOM_MS = 800;
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
/** How long frames are measured after a scroll event, and after the scene opens (ms). */
const SCROLL_SAMPLE_MS = 250;
const OPEN_SAMPLE_MS = 3000;
/** Not counted: the pictures' first drawing, just after they arrive (ms). */
const OPEN_SETTLE_MS = 600;

export interface View {
  width: number;
  height: number;
}

interface SceneProps {
  steps: number;
  step: number;
  tier: Tier;
  zoomed: boolean;
  /** The bar's height, kept clear when zoomed out (px). */
  bar: number;
  view: View;
  pictures: Pictures;
  scroller: RefObject<HTMLDivElement | null>;
  /** About a second of frames, averaged (ms). */
  onFrames: (average: number, slow: boolean) => void;
}

const move = (x: number, y: number) => `translate3d(${Math.round(x * 10) / 10}px, ${Math.round(y * 10) / 10}px, 0)`;

/** What's behind the tree. Fixed to the view. */
export function PaperBackdrop({ steps, step, tier, zoomed, view, pictures, scroller }: Omit<SceneProps, 'bar' | 'onFrames'>) {
  const sky = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLDivElement>(null);
  const near = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const still = tier === 'still';
  /** Still: where the page rests at this step, whatever it's scrolled to; null when it follows the scroll. */
  const fixedTop = still ? scrollForStep(step, steps, view.height) : null;

  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const place = (scrollTop: number) => {
      const climbed = Math.max(0, worldHeight(steps) - view.height - scrollTop);
      if (sky.current) sky.current.style.transform = move(0, climbed * FACTORS.sky);
      if (far.current) far.current.style.transform = move(0, repeatOffset(climbed, FACTORS.far));
      if (near.current) near.current.style.transform = move(0, repeatOffset(climbed, FACTORS.near));
      if (ground.current) ground.current.style.transform = move(0, Math.min(climbed * FACTORS.near, view.height + FOREST_REPEAT));
    };
    place(fixedTop ?? box.scrollTop);
    return fixedTop === null ? onScroll(box, place) : undefined;
  }, [scroller, steps, fixedTop, view.height]);

  return (
    <div className={`paper-back${zoomed ? ' paper-back--wide' : ''}`} aria-hidden="true">
      <div className="paper-art paper-back__air" style={{ backgroundImage: pictures.background('sky') }} />
      <div ref={sky} className="paper-back__sky">
        <div className="paper-art paper-back__sun" style={{ backgroundImage: pictures.background('sun') }} />
        <div className="paper-art paper-back__cloud" style={{ backgroundImage: pictures.background('cloud-big') }} />
        <div className="paper-art paper-back__cloud paper-back__cloud--small" style={{ backgroundImage: pictures.background('cloud-small') }} />
      </div>
      <div className="paper-back__close-up">
        <div ref={far} className="paper-back__forest" style={{ backgroundImage: pictures.background('forest-far') }} />
        <div ref={near} className="paper-back__forest" style={{ backgroundImage: pictures.background('forest-near') }} />
        <div ref={ground} className="paper-back__ground">
          <div className="paper-back__hills" style={{ backgroundImage: pictures.background('far-ground') }} />
        </div>
      </div>
      <div className="paper-back__wide" style={{ backgroundImage: pictures.background('wide-forest') }} />
    </div>
  );
}

/** Calls `place` before the next frame after the box scrolls; the position is read in the event, written in the frame. */
function onScroll(box: HTMLElement, place: (scrollTop: number) => void): () => void {
  let frame = 0;
  let top = 0;
  const run = () => {
    frame = 0;
    place(top);
  };
  const heard = () => {
    top = box.scrollTop;
    if (!frame) frame = requestAnimationFrame(run);
  };
  box.addEventListener('scroll', heard, { passive: true });
  return () => {
    box.removeEventListener('scroll', heard);
    cancelAnimationFrame(frame);
  };
}

/** The tree, its floor, the steps and the squirrel: in the page, inside the scrolling box. */
export function PaperWorld({ steps, step, tier, zoomed, bar, view, pictures, scroller }: Omit<SceneProps, 'onFrames'>) {
  const world = useRef<HTMLDivElement>(null);
  const still = tier === 'still';
  const height = worldHeight(steps);
  const scale = zoomScale(steps, view.height, bar);

  // Zoomed out: the whole tree shrinks onto the bottom of the view, wherever the page is scrolled to.
  const wasZoomed = useRef(zoomed);
  useLayoutEffect(() => {
    const el = world.current;
    const box = scroller.current;
    if (!el || !box) return;
    const small = `translate3d(0, ${box.scrollTop + view.height - height * scale}px, 0) scale(${scale})`;
    el.style.transform = zoomed ? small : '';
    // The floor reaches the view's edges at the small size too, but only while it's wanted: a wider
    // floor makes the whole scrolling layer wider.
    const changed = wasZoomed.current !== zoomed;
    wasZoomed.current = zoomed;
    const gliding = changed && !still;
    el.classList.toggle('paper-world--wide', zoomed || gliding);
    if (!gliding) return;
    const full = 'translate3d(0, 0, 0) scale(1)';
    const zoom = el.animate({ transform: zoomed ? [full, small] : [small, full] }, { duration: ZOOM_MS, easing: EASE });
    zoom.onfinish = () => el.classList.toggle('paper-world--wide', zoomed);
    return () => zoom.cancel();
  }, [zoomed, step, steps, height, scale, view.height, still, scroller]);

  return (
    <div ref={world} className="paper-world" style={{ height, '--paper-scale': scale } as CSSProperties}>
      <Tree steps={steps} step={step} pictures={pictures} />
      <Squirrel steps={steps} step={step} tier={tier} picture={pictures.background('squirrel')} />
    </div>
  );
}

const Tree = memo(
  function Tree({ steps, step, pictures }: { steps: number; step: number; pictures: Pictures }) {
    const { background } = pictures;
    const ground = groundY(steps);
    const all = Array.from({ length: steps }, (_, i) => steps - i);
    const branch = (i: number, read: boolean, arriving = false) => {
      const side = sideOf(i) > 0 ? 'right' : 'left';
      const name: PictureName = `branch-${side}${read ? '' : '-pale'}`;
      return (
        <div
          key={`${i}${read ? 'read' : ''}`}
          className={`paper-art paper-branch paper-branch--${side}${arriving ? ' paper-branch--arriving' : ''}`}
          style={{ top: perchY(i, steps), backgroundImage: background(name) }}
        />
      );
    };
    return (
      <>
        <div aria-hidden="true">
          <div className="paper-track" style={{ top: perchY(steps, steps), height: ground - perchY(steps, steps) }} />
          {!background('floor-front') && <div className="paper-plain-ground" style={{ top: ground }} />}
          {all.map((i) => (i === step ? [branch(i, false), branch(i, true, true)] : branch(i, i < step)))}
          <div className="paper-trunk" style={{ top: crownTop(steps) + 320, height: ground + 40 - crownTop(steps) - 320, backgroundImage: background('trunk') }} />
          <div className="paper-art paper-crown" style={{ top: crownTop(steps), backgroundImage: background('crown') }} />
          <div className="paper-floor" style={{ top: ground, backgroundImage: background('floor-back') }} />
          <div className="paper-art paper-roots" style={{ top: ground, backgroundImage: background('roots') }} />
          <div className="paper-floor" style={{ top: ground, backgroundImage: background('floor-front') }} />
        </div>
        <Steps steps={steps} step={step} top={perchY(steps, steps) + 4 - STEP / 2} read={background('step-read')} unread={background('step-unread')} />
      </>
    );
  },
  (a, b) => a.steps === b.steps && a.step === b.step && a.pictures.loaded.size === b.pictures.loaded.size,
);

function Steps({ steps, step, top, read, unread }: { steps: number; step: number; top: number; read?: string; unread?: string }) {
  return (
    <ol className="paper-steps" reversed style={{ top }}>
      {Array.from({ length: steps }, (_, i) => steps - i).map((i) => {
        const picture = i <= step ? read : unread;
        return (
          <li key={i} className={`paper-step${i <= step ? ' paper-step--read' : ''}`} aria-current={i === step ? 'step' : undefined}>
            <span className={`paper-art paper-step__disc${picture ? '' : ' paper-step__disc--plain'}`} style={{ backgroundImage: picture }}>
              {i}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The traveller: at rest on its branch, hopping to the next when the step changes. */
function Squirrel({ steps, step, tier, picture }: { steps: number; step: number; tier: Tier; picture?: string }) {
  const body = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const last = useRef({ steps, step });
  const at = restingPlace(step, steps);

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { steps, step };
    if (before.steps !== steps || before.step === step || tier === 'still' || !body.current || !turn.current) return;
    const from = restingPlace(before.step, steps);
    const to = restingPlace(step, steps);
    const hop = body.current.animate(
      { transform: hopPath(from, to).map((p) => move(p.x, p.y)) },
      { duration: HOP_MS, easing: 'cubic-bezier(0.35, 0, 0.45, 1)' },
    );
    // It looks where it's going, and turns round once it's there.
    const facing = turn.current.animate(
      [
        { transform: `scaleX(${from.side})` },
        { transform: `scaleX(${from.side})`, offset: 0.85 },
        { transform: `scaleX(${to.side})` },
      ],
      { duration: HOP_MS + 150 },
    );
    return () => {
      hop.cancel();
      facing.cancel();
    };
  }, [step, steps, tier]);

  const ambient = tier === 'full' || tier === 'no-close';
  return (
    <div ref={body} className="paper-squirrel" style={{ top: at.y, marginLeft: at.x }} aria-hidden="true">
      <div ref={turn} className="paper-squirrel__turn" style={{ transform: `scaleX(${at.side})` }}>
        <div className={`paper-art paper-squirrel__body${ambient ? ' paper-squirrel__body--breathing' : ''}`} style={{ backgroundImage: picture }}>
          {!picture && '🐿️'}
        </div>
      </div>
    </div>
  );
}

/** What passes in front, moved faster than the page; and the frame count, taken while anything moves. */
export function PaperFront({ steps, tier, zoomed, view, pictures, scroller, onFrames }: Omit<SceneProps, 'step' | 'bar'>) {
  const front = useRef<HTMLDivElement>(null);
  const shown = zoomed || tier === 'still' ? [] : passers(steps).filter((p) => tier === 'full' || p.factor !== FACTORS.close);
  const flutter = tier === 'full' || tier === 'no-close';

  useLayoutEffect(() => {
    const box = scroller.current;
    const holder = front.current;
    if (!box || !holder || zoomed || tier === 'still') return;
    const list = passers(steps).filter((p) => tier === 'full' || p.factor !== FACTORS.close);
    const place = (scrollTop: number) => {
      list.forEach((p, i) => {
        const el = holder.children[i] as HTMLElement | undefined;
        if (!el) return;
        const where = passerPlace(p, scrollTop, view.width, view.height);
        el.hidden = where === null;
        if (where) el.style.transform = move(where.x - p.size / 2, where.y - p.size / 2);
      });
    };
    place(box.scrollTop);
    return onScroll(box, place);
  }, [scroller, steps, tier, zoomed, view]);

  const heard = useRef(onFrames);
  useEffect(() => {
    heard.current = onFrames;
  }, [onFrames]);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let count = { frames: 0, ms: 0 };
    const sampler = frameSampler(browserFrameHost(), (dt) => {
      if (dt > FRAME_BREAK_MS) return;
      const next = countFrame(count, dt);
      count = next.count;
      if (next.average !== undefined) heard.current(next.average, next.slow === true);
    });
    const scrolled = () => sampler.keepAlive(SCROLL_SAMPLE_MS);
    // Not while the pictures are still arriving: that's loading, not drawing.
    if (!pictures.settled) return;
    const begin = window.setTimeout(() => {
      sampler.keepAlive(OPEN_SAMPLE_MS);
      box.addEventListener('scroll', scrolled, { passive: true });
    }, OPEN_SETTLE_MS);
    return () => {
      window.clearTimeout(begin);
      box.removeEventListener('scroll', scrolled);
      sampler.stop();
    };
  }, [scroller, tier, steps, pictures.settled]);

  return (
    <div ref={front} className="paper-front" aria-hidden="true">
      {shown.map((p, i) => (
        <div key={i} className="paper-passer" hidden style={{ width: p.size, height: p.size }}>
          <div
            className={`paper-art paper-passer__art${flutter && p.factor === FACTORS.butterfly ? ' paper-passer__art--flutter' : ''}`}
            style={{ backgroundImage: pictures.background(p.kind) }}
          />
        </div>
      ))}
    </div>
  );
}
