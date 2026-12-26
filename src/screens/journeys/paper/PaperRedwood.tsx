import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import {
  backdropAt,
  crownTop,
  FACTORS,
  groundY,
  hopPath,
  move,
  passerPlace,
  passers,
  perchY,
  restingPlace,
  scrollForStep,
  sideOf,
  stepTop,
  worldHeight,
  zoomScale,
  type Tier,
} from '../../../journeys/paperScene';
import type { PictureName, Pictures } from './pictures';
import type { Scroller } from './usePaperFrames';

/**
 * The pieces of Redwood Tree in cut paper (docs/journeys.md, "Paper art"), put together by the
 * journey screen (PaperJourney.tsx), the finale (PaperFinale.tsx) and #/dev/redwood. Back to front:
 * the sky and forest (fixed, moved slower than the page), the tree and its floor (in the page, so the
 * browser scrolls them), and what passes in front (fixed, moved faster). Only transforms and opacity
 * change; the pictures' blur and shadows are baked in.
 */

/** How long a hop takes, and the zoom (ms). */
export const HOP_MS = 700;
const ZOOM_MS = 800;
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';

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
  scroller: RefObject<Scroller | null>;
}

/**
 * What's behind the tree. Fixed to the view. Still, it shows the reader's step's place (or `restTop`),
 * or stays exactly where it was if it had been following the page (a slow device: no jump).
 */
export function PaperBackdrop({ steps, step, tier, zoomed, view, pictures, scroller, restTop }: Omit<SceneProps, 'bar'> & { restTop?: number }) {
  const sky = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLDivElement>(null);
  const near = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const still = tier === 'still';
  const followed = useRef(false);
  const rest = restTop ?? scrollForStep(step, steps, view.height);

  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const place = (scrollTop: number) => {
      const at = backdropAt(scrollTop, steps, view.height);
      if (sky.current) sky.current.style.transform = move(0, at.sky);
      if (far.current) far.current.style.transform = move(0, at.far);
      if (near.current) near.current.style.transform = move(0, at.near);
      if (ground.current) ground.current.style.transform = move(0, at.ground);
    };
    if (still) {
      if (!followed.current) place(rest);
      return;
    }
    followed.current = true;
    place(box.scrollTop);
    return onScroll(box, place);
  }, [scroller, steps, still, rest, view.height]);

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
function onScroll(box: Scroller, place: (scrollTop: number) => void): () => void {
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
export function PaperWorld({ steps, step, tier, zoomed, bar, view, pictures, scroller }: SceneProps) {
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
      <Tree steps={steps} step={step} pictures={pictures} arriving />
      <Steps steps={steps} step={step} pictures={pictures} />
      <Squirrel steps={steps} step={step} tier={tier} picture={pictures.background('squirrel')} />
    </div>
  );
}

interface TreeProps {
  steps: number;
  step: number;
  pictures: Pictures;
  /** The step's branch takes its colour as the squirrel lands on it. */
  arriving?: boolean;
  /** Only the branches from this step up (the finale's view of the treetop). */
  lowest?: number;
}

/** The trunk, branches, crown and floor. */
export const Tree = memo(
  function Tree({ steps, step, pictures, arriving = false, lowest = 1 }: TreeProps) {
    const { background } = pictures;
    const ground = groundY(steps);
    const all = Array.from({ length: steps - lowest + 1 }, (_, i) => steps - i);
    const branch = (i: number, read: boolean, colouring = false) => {
      const side = sideOf(i) > 0 ? 'right' : 'left';
      const name: PictureName = `branch-${side}${read ? '' : '-pale'}`;
      return (
        <div
          key={`${i}${read ? 'read' : ''}`}
          className={`paper-art paper-branch paper-branch--${side}${colouring ? ' paper-branch--arriving' : ''}`}
          style={{ top: perchY(i, steps), backgroundImage: background(name) }}
        />
      );
    };
    return (
      <div aria-hidden="true">
        <div className="paper-track" style={{ top: perchY(steps, steps), height: ground - perchY(steps, steps) }} />
        {!background('floor-front') && <div className="paper-plain-ground" style={{ top: ground }} />}
        {all.map((i) => (i === step && arriving ? [branch(i, false), branch(i, true, true)] : branch(i, i <= step)))}
        <div className="paper-trunk" style={{ top: crownTop(steps) + 320, height: ground + 40 - crownTop(steps) - 320, backgroundImage: background('trunk') }} />
        <div className="paper-art paper-crown" style={{ top: crownTop(steps), backgroundImage: background('crown') }} />
        <div className="paper-floor" style={{ top: ground, backgroundImage: background('floor-back') }} />
        <div className="paper-art paper-roots" style={{ top: ground, backgroundImage: background('roots') }} />
        <div className="paper-floor" style={{ top: ground, backgroundImage: background('floor-front') }} />
      </div>
    );
  },
  (a, b) => a.steps === b.steps && a.step === b.step && a.arriving === b.arriving && a.lowest === b.lowest && a.pictures.loaded.size === b.pictures.loaded.size,
);

/** A step's numbered paper disc. */
export function StepDisc({ step, read, pictures }: { step: number; read: boolean; pictures: Pictures }) {
  const picture = pictures.background(read ? 'step-read' : 'step-unread');
  return (
    <span className={`paper-art paper-step__disc${picture ? '' : ' paper-step__disc--plain'}`} style={{ backgroundImage: picture }} aria-hidden="true">
      {step}
    </span>
  );
}

/** The developer page's steps: numbers only. */
function Steps({ steps, step, pictures }: { steps: number; step: number; pictures: Pictures }) {
  return (
    <ol className="paper-steps" reversed style={{ top: stepTop(steps, steps) }}>
      {Array.from({ length: steps }, (_, i) => steps - i).map((i) => (
        <li key={i} className={`paper-step${i <= step ? ' paper-step--read' : ''}`} aria-label={String(i)} aria-current={i === step ? 'step' : undefined}>
          <StepDisc step={i} read={i <= step} pictures={pictures} />
        </li>
      ))}
    </ol>
  );
}

interface SquirrelProps {
  steps: number;
  step: number;
  tier: Tier;
  picture?: string;
  /** The reader's avatar, worn as a badge. */
  badge?: ReactNode;
  hopMs?: number;
}

/** The traveller: at rest on its branch, hopping to the next when the step changes. */
export function Squirrel({ steps, step, tier, picture, badge, hopMs = HOP_MS }: SquirrelProps) {
  const body = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLSpanElement>(null);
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
      { duration: hopMs, easing: 'cubic-bezier(0.35, 0, 0.45, 1)' },
    );
    // It looks where it's going, and turns round once it's there.
    const turning = [{ transform: `scaleX(${from.side})` }, { transform: `scaleX(${from.side})`, offset: 0.85 }, { transform: `scaleX(${to.side})` }];
    const facing = [turn.current, face.current].map((el) => el?.animate(turning, { duration: hopMs + 150 }));
    return () => {
      hop.cancel();
      facing.forEach((animation) => animation?.cancel());
    };
  }, [step, steps, tier, hopMs]);

  const ambient = tier === 'full' || tier === 'no-close';
  return (
    <div ref={body} className="paper-squirrel" style={{ top: at.y, marginLeft: at.x }} aria-hidden="true">
      <div ref={turn} className="paper-squirrel__turn" style={{ transform: `scaleX(${at.side})` }}>
        <div className={`paper-art paper-squirrel__body${ambient ? ' paper-squirrel__body--breathing' : ''}`} style={{ backgroundImage: picture }}>
          {!picture && '🐿️'}
        </div>
        {badge && (
          <div className="paper-badge">
            {/* Turned with the squirrel, and back: the avatar itself never shows in a mirror. */}
            <span ref={face} className="paper-badge__face" style={{ transform: `scaleX(${at.side})` }}>
              {badge}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Which passers a layer holds: the journey screen draws butterflies behind its numbers and covers, close leaves over them. */
export type FrontKind = 'all' | 'butterflies' | 'close';

const passing = (steps: number, tier: Tier, kind: FrontKind) =>
  passers(steps).filter((p) => (p.factor === FACTORS.close ? tier === 'full' && kind !== 'butterflies' : kind !== 'close'));

/** What passes in front of the tree, moved faster than the page. */
export function PaperFront({ steps, tier, zoomed, view, pictures, scroller, kind = 'all' }: Omit<SceneProps, 'step' | 'bar'> & { kind?: FrontKind }) {
  const front = useRef<HTMLDivElement>(null);
  const shown = zoomed || tier === 'still' ? [] : passing(steps, tier, kind);
  const flutter = tier === 'full' || tier === 'no-close';

  useLayoutEffect(() => {
    const box = scroller.current;
    const holder = front.current;
    if (!box || !holder || zoomed || tier === 'still') return;
    const list = passing(steps, tier, kind);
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
  }, [scroller, steps, tier, zoomed, view, kind]);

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
