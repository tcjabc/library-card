import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { isMoving, panMs, STARS_MS, ZOOM_OUT_MS, type FinishPhase, type MovingPhase } from '../../../journeys/finale';
import {
  burst,
  BURST_AFTER_MS,
  BURST_MS,
  climbStops,
  DUSK_MS,
  FOREST_FACTORS,
  LEAP_AFTER_MS,
  LEAP_MS,
  leapStops,
  panCamera,
  passesBy,
  repeatStops,
  stepFromCrown,
  WORDS_AFTER_MS,
  WORDS_MS,
  wordsBox,
  zoomPlan,
  type Placed,
  type Stop,
} from '../../../journeys/paperMoves';
import {
  backdropAt,
  countFrame,
  FACTORS,
  lowerTier,
  move as moveTo,
  NO_FRAMES,
  passerAt,
  passers,
  restingPlace,
  stepTop,
  worldHeight,
  type Tier,
} from '../../../journeys/paperScene';
import { FRAME_BREAK_MS } from '../../../journeys/sceneBudget';
import { browserFrameHost, frameSampler } from '../sceneFrames';
import { readJourneySlow } from '../sceneMotionDev';
import { PaperBackdrop, Squirrel, StepDisc, Tree, type View } from './PaperRedwood';
import { finishPictures, noFinish, TWINKLES, usePictures } from './pictures';
import { useBarColour } from './useBarColour';
import type { Scroller } from './usePaperFrames';
import './paper.css';
import './paperJourney.css';
import './paperFinale.css';

const EASE = 'ease-in-out';
/** Kept clear above the zoomed-out squirrel: a phone's notch (px). */
const TOP_CLEAR = 60;

export interface PaperFinaleProps {
  steps: number;
  /** The reader's avatar, on the squirrel's badge. */
  avatar?: string;
  phase: FinishPhase;
  /** The level it starts at, and whether slow frames lower it. */
  tier: Tier;
  lowers: boolean;
  /** Held where it is (the app is hidden). */
  paused: boolean;
  /** This phase stands still this long first (ms; finale.FINISH_SETTLE_MS): its first drawing. */
  settle: number;
  /** The pictures are there. */
  onReady: () => void;
  /** Slow frames took it to Still. */
  onSlow: () => void;
  /** It can't be drawn: a picture it needs didn't load. */
  onMissing: () => void;
  /** Each frame of a moving phase, for #/dev/redwood. */
  onFrame?: (phase: MovingPhase, dt: number, tier: Tier) => void;
}

const stops = (list: readonly Stop[], dx = 0, dy = 0): Keyframe[] => list.map((s) => ({ offset: s.offset, transform: moveTo(s.x + dx, s.y + dy) }));
const placed = ({ y, scale }: Placed) => `translate3d(0, ${y}px, 0) scale(${scale})`;
const across = (a: string, b: string): Keyframe[] => [{ transform: a }, { transform: b }];
const fade = (...shown: number[]): Keyframe[] => shown.map((opacity) => ({ opacity }));

/**
 * Redwood Tree's finish in cut paper (docs/journeys.md, "The finish"), filling its box: the pan up the
 * tree, the squirrel's leap to the crown with butterflies bursting out, the zoom-out, and "Well Done"
 * in stars. The phases and their times are the celebration's (finale.ts); each phase here rests in its
 * finished place and plays an animation up to there, so dropping one always leaves a finished picture.
 * Only transforms and opacity move. Dark mode's dimming sheet is under the stars and the squirrel.
 */
export default function PaperFinale({ steps, avatar, phase, tier: first, lowers, paused, settle, onReady, onSlow, onMissing, onFrame }: PaperFinaleProps) {
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    // The dialog has no size until it opens, which can be after this.
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = el;
      if (width && height) setView((v) => (v?.width === width && v.height === height ? v : { width, height }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const [wanted] = useState(() => finishPictures(first));
  const pictures = usePictures(wanted);
  const missing = noFinish(pictures);
  const ready = pictures.arrived && !missing && view !== null;
  useEffect(() => {
    if (missing) onMissing();
    else if (ready) onReady();
  }, [missing, ready, onMissing, onReady]);

  const [level, setLevel] = useState(first);
  const heard = useRef({ onSlow, onFrame });
  useEffect(() => {
    heard.current = { onSlow, onFrame };
  });

  const width = view?.width ?? 0;
  const height = view?.height ?? 0;
  const pan = useMemo(() => panCamera(steps, height), [steps, height]);
  const zoom = useMemo(() => zoomPlan(steps, height, TOP_CLEAR), [steps, height]);
  const going = useMemo(() => passers(steps).filter((p) => passesBy(p, pan.from, zoom.top, width, height)), [steps, pan, zoom, width, height]);
  const flying = useMemo(() => burst(width, zoom.squirrel[0].y), [width, zoom]);
  const moving = isMoving(phase);

  /* The moves ---------------------------------------------------------------- */

  const running = useRef<Animation[]>([]);
  const held = useRef(paused);
  /** How far this phase had got, when its animations are made again (the screen was turned). */
  const reached = useRef<{ phase: FinishPhase; at: number }>({ phase, at: 0 });

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !height || !isMoving(phase)) return;
    const list: Animation[] = [];
    const add = (piece: Element | null | undefined, frames: Keyframe[], { delay = 0, ...timing }: KeyframeAnimationOptions) => {
      if (piece) list.push(piece.animate(frames, { fill: 'both', delay: settle + Number(delay), ...timing }));
    };
    const find = (name: string) => el.querySelector(name);
    const feet = zoom.squirrel[0].y + zoom.top;

    /** The view climbs from one place on the tree to another, everything at its own speed. */
    const climb = (from: number, to: number, timing: KeyframeAnimationOptions) => {
      const [low, high] = [backdropAt(from, steps, height), backdropAt(to, steps, height)];
      const [far, near] = el.querySelectorAll('.paper-back__forest');
      add(find('.paper-finish__camera'), across(moveTo(0, -from), moveTo(0, -to)), timing);
      add(find('.paper-finish__rider'), across(moveTo(0, feet - from), moveTo(0, feet - to)), timing);
      add(find('.paper-back__sky'), across(moveTo(0, low.sky), moveTo(0, high.sky)), timing);
      [far, near].forEach((forest, i) => add(forest, stops(repeatStops(from, to, steps, height, FOREST_FACTORS[i])), timing));
      // Not the backdrop's own limit, which it reaches part-way: the same speed once it's out of view.
      const sunk = (top: number) => Math.max(0, pan.from - top) * FACTORS.near;
      add(find('.paper-back__ground'), across(moveTo(0, sunk(from)), moveTo(0, sunk(to))), timing);
      el.querySelectorAll('.paper-finish__passers > *').forEach((piece, i) => {
        const p = going[i];
        const at = (top: number) => {
          const { x, y } = passerAt(p, top, width, height);
          return moveTo(x - p.size / 2, y - p.size / 2);
        };
        add(piece, across(at(from), at(to)), timing);
      });
    };

    if (phase === 'pan') {
      const timing = { duration: panMs(steps), easing: EASE };
      climb(pan.from, pan.to, timing);
      const hops = climbStops(steps);
      const last = stepFromCrown(steps);
      add(find('.paper-squirrel'), stops(hops.body, last.x, last.y), timing);
      for (const name of ['.paper-squirrel__turn', '.paper-badge__face']) add(find(name), hops.facing.map(({ offset, side }) => ({ offset, transform: `scaleX(${side})` })), timing);
    } else if (phase === 'payoff') {
      const timing = { duration: LEAP_MS, delay: LEAP_AFTER_MS, easing: EASE };
      climb(pan.to, zoom.top, timing);
      add(find('.paper-squirrel'), stops(leapStops(steps)), { ...timing, easing: 'cubic-bezier(0.35, 0, 0.45, 1)' });
      add(find('.paper-finish__passers'), fade(1, 0), { duration: LEAP_MS });
      el.querySelectorAll('.paper-finish__burst > *').forEach((piece, i) => {
        const b = flying[i];
        const timing = { duration: BURST_MS - 135, delay: BURST_AFTER_MS + b.after };
        const from = `${moveTo(-b.size / 2, -60 - b.size / 2)} scale(0.2)`;
        const to = `${moveTo(b.x - b.size / 2, b.y - b.size / 2)} scale(1)`;
        add(piece, across(from, to), { ...timing, easing: 'cubic-bezier(0.15, 0.7, 0.4, 1)' });
        add(piece, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], timing);
      });
    } else if (phase === 'zoom') {
      const timing = { duration: ZOOM_OUT_MS, easing: EASE };
      const start = backdropAt(zoom.top, steps, height);
      add(find('.paper-finish__camera'), across(placed(zoom.tree[0]), placed(zoom.tree[1])), timing);
      add(find('.paper-finish__rider'), across(placed(zoom.squirrel[0]), placed(zoom.squirrel[1])), timing);
      add(find('.paper-back__sky'), across(moveTo(0, start.sky), moveTo(0, 0)), timing);
      // The close-up forest stays where the climb left it while it fades.
      el.querySelectorAll('.paper-back__forest').forEach((forest, i) => {
        const place = moveTo(0, i ? start.near : start.far);
        add(forest, across(place, place), timing);
      });
      const ground = moveTo(0, start.ground);
      add(find('.paper-back__ground'), across(ground, ground), timing);
      add(find('.paper-back__close-up'), fade(1, 0), timing);
      add(find('.paper-back__wide'), fade(0, 1), timing);
      add(find('.paper-steps'), fade(1, 0), timing);
      add(find('.paper-finish__dusk'), fade(0, 0), timing);
      add(find('.paper-finish__stars'), fade(0, 0), timing);
    } else {
      add(find('.paper-finish__dusk'), fade(0, 1), { duration: DUSK_MS, easing: EASE });
      add(find('.paper-finish__stars'), fade(0, 1), { duration: WORDS_MS, delay: WORDS_AFTER_MS, easing: 'ease-out' });
    }

    const at = reached.current.phase === phase ? reached.current.at : 0;
    reached.current = { phase, at };
    for (const animation of list) {
      if (at) animation.currentTime = at;
      if (held.current) animation.pause();
    }
    running.current = list;
    return () => {
      reached.current = { phase, at: Number(list[0]?.currentTime ?? 0) };
      list.forEach((animation) => animation.cancel());
      running.current = [];
    };
  }, [phase, settle, steps, width, height, pan, zoom, going, flying]);

  // Hidden: everything holds where it is, and carries on when it's back.
  useLayoutEffect(() => {
    held.current = paused;
    for (const animation of running.current) {
      if (paused && animation.playState === 'running') animation.pause();
      if (!paused && animation.playState === 'paused') animation.play();
    }
  }, [paused]);

  /* Slow devices: a second of slow frames lowers the level, and it stays lowered for the rest. */

  const measured = useRef({ count: NO_FRAMES, level: first });
  useEffect(() => {
    if (!isMoving(phase) || paused || !ready) return;
    const pretendSlow = readJourneySlow();
    const sampler = frameSampler(browserFrameHost(), (dt) => {
      const now = measured.current;
      if (dt <= FRAME_BREAK_MS && lowers && now.level !== 'still') {
        const next = countFrame(now.count, dt, pretendSlow);
        now.count = next.count;
        if (next.slow) {
          now.level = lowerTier(now.level);
          setLevel(now.level);
        }
      }
      heard.current.onFrame?.(phase, dt, now.level);
      if (now.level === 'still') {
        sampler.stop();
        heard.current.onSlow();
      }
    });
    const begin = window.setTimeout(() => sampler.keepAlive(panMs(steps) + STARS_MS), settle);
    return () => {
      window.clearTimeout(begin);
      sampler.stop();
    };
  }, [phase, paused, ready, lowers, settle, steps]);

  /* The picture -------------------------------------------------------------- */

  const { background } = pictures;
  const wide = phase === 'zoom' || phase === 'stars' || phase === 'still-stars' || phase === 'party';
  const landed = wide && phase !== 'zoom';
  useBarColour(root, landed);
  const tier: Tier = moving || phase === 'waiting' ? level : 'still';
  const ambient = tier === 'full' || tier === 'no-close';
  const fixed = useMemo(() => ({ current: { scrollTop: zoom.top, addEventListener: () => {}, removeEventListener: () => {} } satisfies Scroller }), [zoom]);
  const words = wordsBox(width, height, zoom.squirrel[1].y);
  const seat = restingPlace(steps, steps);
  const [near, small] = zoom.tree;
  // The sky beside the crown, down to where the forest starts.
  const open = { width: `calc(50% - ${230 * small.scale + 8}px)`, height: Math.min(270, height * 0.3), backgroundImage: background('sky-stars') };

  return (
    <div
      ref={root}
      className={`paper-finish${pictures.arrived ? ' paper-page--ready' : ''}${ambient ? '' : ' paper-page--still'}${phase === 'payoff' || wide ? ' paper-finish--wide' : ''}${phase === 'payoff' ? ' paper-finish--ahead' : ''}${landed ? ' paper-finish--landed' : ''}`}
      data-phase={phase}
      data-motion={tier}
      aria-hidden="true"
    >
      {view && (
        <>
          <PaperBackdrop steps={steps} step={steps} tier="still" zoomed={wide} view={view} pictures={pictures} scroller={fixed} restTop={wide ? pan.from : zoom.top} />
          <div className="paper-finish__camera" style={{ height: worldHeight(steps), transform: wide ? placed(small) : placed(near), '--paper-scale': small.scale } as CSSProperties}>
            <Tree steps={steps} step={steps} pictures={pictures} />
            <ol className="paper-steps" style={{ top: stepTop(steps, steps), opacity: wide ? 0 : 1 }}>
              {Array.from({ length: steps }, (_, i) => steps - i).map((i) => (
                <li key={i} className="paper-step paper-step--read">
                  <StepDisc step={i} read pictures={pictures} />
                </li>
              ))}
            </ol>
          </div>
          {(phase === 'waiting' || phase === 'pan' || phase === 'payoff') && (
            <div className="paper-front paper-finish__passers">
              {going.map((p, i) => {
                const { x, y } = passerAt(p, zoom.top, width, height);
                const close = p.factor === FACTORS.close;
                // Kept, not drawn, when a level drops it: the others' animations go on.
                return (
                  <div key={i} className="paper-passer" hidden={close && tier !== 'full'} style={{ width: p.size, height: p.size, transform: moveTo(x - p.size / 2, y - p.size / 2) }}>
                    <div className={`paper-art paper-passer__art${ambient && !close ? ' paper-passer__art--flutter' : ''}`} style={{ backgroundImage: background(p.kind) }} />
                  </div>
                );
              })}
            </div>
          )}
          {phase === 'payoff' && (
            <div className="paper-finish__burst" style={{ top: zoom.squirrel[0].y }}>
              {flying.map((b, i) => (
                <div key={i} className="paper-passer" style={{ width: b.size, height: b.size, opacity: 0 }}>
                  <div className={`paper-art paper-passer__art${ambient ? ' paper-passer__art--flutter' : ''}`} style={{ backgroundImage: background(b.kind) }} />
                </div>
              ))}
            </div>
          )}
          <div className="paper-finish__dusk" />
          <div className="paper-dim" />
          <div className="paper-finish__stars">
            <div className="paper-finish__sky-stars" style={{ ...open, left: 0 }} />
            <div className="paper-finish__sky-stars" style={{ ...open, right: 0 }} />
            <div
              className="paper-art paper-finish__words"
              style={{ width: words.width, height: words.height, top: words.top, marginLeft: -words.width / 2, backgroundImage: background('well-done') }}
            >
              {phase === 'stars' &&
                ambient &&
                TWINKLES.map(([x, y], i) => (
                  <span
                    key={i}
                    className="paper-art paper-finish__twinkle"
                    style={{ left: `${x * 100}%`, top: `${y * 100}%`, backgroundImage: background('twinkle'), animationDelay: `${WORDS_AFTER_MS + ((i * 5) % TWINKLES.length) * 170}ms` }}
                  />
                ))}
            </div>
          </div>
          <div className="paper-finish__rider" style={{ transform: placed(zoom.squirrel[wide ? 1 : 0]) }}>
            <div className="paper-finish__seat" style={{ transform: moveTo(-seat.x, -seat.y) }}>
              <Squirrel steps={steps} step={steps} tier={tier} picture={background('squirrel')} badge={avatar} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Fetches a paper finish's pictures while the question is up, and holds them decoded for it. */
export function FinishPictures({ tier }: { tier: Tier }) {
  const [wanted] = useState(() => finishPictures(tier));
  usePictures(wanted);
  return null;
}
