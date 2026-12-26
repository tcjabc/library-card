import { use, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { isMoving, panMs, STARS_MS, ZOOM_OUT_MS, type FinishPhase, type MovingPhase } from '../../../journeys/finale';
import {
  climbStops,
  DUSK_MS,
  evenly,
  layerStops,
  panCamera,
  passesBy,
  stepFromFinish,
  WORDS_AFTER_MS,
  WORDS_MS,
  wordsBox,
  zoomPlan,
  type Placed,
  type Stop,
} from '../../../journeys/paperMoves';
import {
  climbedAt,
  countFrame,
  isClose,
  layerAt,
  layoutOf,
  lowerTier,
  move as moveTo,
  NO_FRAMES,
  passerAt,
  type FinishPiece,
  type Tier,
} from '../../../journeys/paperScene';
import type { JourneyId } from '../../../journeys/journeys';
import { FRAME_BREAK_MS } from '../../../journeys/sceneBudget';
import { browserFrameHost, frameSampler } from '../sceneFrames';
import { readJourneySlow } from '../sceneMotionDev';
import { loadPaper } from './loadPaper';
import { PaperBackdrop, PasserArt, PieceArt, Steps, Track, Traveller, type View } from './PaperScenery';
import { sceneStyle, skyTransform, wholeSky } from './paperStyle';
import { finishPictures, noFinish, TWINKLES, usePictures, type PaperArt } from './pictures';
import { useBarColour } from './useBarColour';
import type { Scroller } from './usePaperFrames';
import './paper.css';
import './paperJourney.css';
import './paperFinale.css';

const EASE = 'ease-in-out';
/** Kept clear above the zoomed-out world: a phone's notch (px). */
const TOP_CLEAR = 60;

export interface PaperFinaleProps {
  /** The journey whose finish it is. */
  theme: JourneyId;
  steps: number;
  /** The reader's avatar, with the traveller. */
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
  /** Each frame of a moving phase, for the developer pages. */
  onFrame?: (phase: MovingPhase, dt: number, tier: Tier) => void;
}

const stops = (list: readonly Stop[], dx = 0, dy = 0): Keyframe[] => list.map((s) => ({ offset: s.offset, transform: moveTo(s.x + dx, s.y + dy) }));
const placed = ({ x = 0, y, scale }: Placed & { x?: number }) => `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
const across = (a: string, b: string): Keyframe[] => [{ transform: a }, { transform: b }];
const fade = (...shown: number[]): Keyframe[] => shown.map((opacity) => ({ opacity }));

/** A paper journey's finish, once its own art is here. */
export default function PaperFinale(props: PaperFinaleProps) {
  return <Finish {...props} art={use(loadPaper(props.theme))} />;
}

/**
 * A finish in cut paper (docs/journeys.md, "The finish"), filling its box: the pan along the whole
 * journey, the traveller's payoff at its end, the zoom-out, and "Well Done" in stars. What the payoff is
 * and where everything goes is the journey's scene (paperScene.ts). The phases and their times are the
 * celebration's (finale.ts); each phase here rests in its finished place and plays an animation up to
 * there, so dropping one always leaves a finished picture. Only transforms and opacity move. Dark mode's
 * dimming sheet is under the stars and the traveller.
 */
function Finish({ art, steps, avatar, phase, tier: first, lowers, paused, settle, onReady, onSlow, onMissing, onFrame }: PaperFinaleProps & { art: PaperArt }) {
  const { scene } = art;
  const { payoff, traveller } = scene;
  const layout = layoutOf(scene, steps);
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

  const [wanted] = useState(() => finishPictures(art, first));
  const pictures = usePictures(art, wanted);
  const missing = noFinish(art, pictures);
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
  const pan = useMemo(() => panCamera(scene, steps, height), [scene, steps, height]);
  const zoom = useMemo(() => zoomPlan(scene, steps, height, TOP_CLEAR), [scene, steps, height]);
  const going = useMemo(() => scene.passers(layoutOf(scene, steps)).filter((p) => passesBy(p, pan.from, pan.to, width, height) || passesBy(p, pan.to, zoom.top, width, height)), [scene, steps, pan, zoom, width, height]);
  const flying = useMemo(() => payoff.burst?.(width, zoom.traveller[0].y) ?? [], [payoff, width, zoom]);
  const staying = useMemo(() => payoff.stay?.(layoutOf(scene, steps)) ?? [], [payoff, scene, steps]);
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
    const [rider] = zoom.traveller;
    const feet = rider.y + zoom.top;

    /** The view goes from one place in the world to another, everything at its own speed; the traveller comes to its size at the end. */
    const climb = (from: number, to: number, timing: KeyframeAnimationOptions, sizes: [number, number]) => {
      const ride = (top: number, scale: number) => placed({ x: rider.x, y: feet - top, scale });
      add(find('.paper-finish__camera'), across(moveTo(0, -from), moveTo(0, -to)), timing);
      add(find('.paper-finish__rider'), across(ride(from, sizes[0]), ride(to, sizes[1])), timing);
      if (scene.sky.span > 1) add(find('.paper-back__sky'), across(skyTransform(scene, from, steps, height), skyTransform(scene, to, steps, height)), timing);
      scene.layers.forEach((layer, i) => add(find(`[data-layer="${i}"]`), stops(layerStops(scene, layer, from, to, steps, height)), timing));
      el.querySelectorAll('.paper-finish__passers > *').forEach((piece, i) => {
        const p = going[i];
        const at = (top: number) => {
          const { x, y } = passerAt(p, top, width, height);
          return moveTo(x - p.w / 2, y - p.h / 2);
        };
        add(piece, across(at(from), at(to)), timing);
      });
    };
    /** What the payoff brings: from where it starts to its place, `last` being how it ends. */
    const bring = (piece: Element, b: FinishPiece, end: string, last: number) => {
      const timing = { duration: b.ms, delay: b.after };
      const { x = 0, y = 0, scale = 1 } = b.from;
      add(piece, across(`${end} translate3d(${x}px, ${y}px, 0) scale(${scale})`, `${end} translate3d(0px, 0px, 0) scale(1)`), { ...timing, easing: b.easing ?? 'cubic-bezier(0.15, 0.7, 0.4, 1)' });
      add(piece, last ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], timing);
    };

    if (phase === 'pan') {
      const timing = { duration: panMs(steps), easing: EASE };
      climb(pan.from, pan.to, timing, [1, 1]);
      const hops = climbStops(scene, steps);
      const last = stepFromFinish(scene, steps);
      add(find('.paper-traveller'), stops(hops.body, last.x, last.y), timing);
      if (traveller.turns)
        for (const name of ['.paper-traveller__turn', '.paper-badge__face']) add(find(name), hops.facing.map(({ offset, side }) => ({ offset, transform: `scaleX(${side})` })), timing);
    } else if (phase === 'payoff') {
      const timing = { duration: payoff.ms, delay: payoff.after, easing: EASE };
      climb(pan.to, zoom.top, timing, [1, rider.scale]);
      const { rest, finish } = layoutOf(scene, steps);
      add(find('.paper-traveller'), stops(evenly(payoff.path(rest(steps), finish))), { ...timing, easing: payoff.easing ?? EASE });
      add(find('.paper-finish__passers'), fade(1, 0), { duration: payoff.ms });
      // What it wears changes at once, part-way.
      const change = Math.max(1, payoff.change ?? payoff.after + payoff.ms);
      el.querySelectorAll<HTMLElement>('.paper-traveller__art[data-when]').forEach((piece) => {
        const when = piece.dataset.when!.split(' ');
        const [before, after] = [when.includes('way') ? 1 : 0, when.includes('finish') ? 1 : 0];
        if (before !== after) add(piece, [{ opacity: before }, { opacity: before, offset: 0.98 }, { opacity: after }], { duration: change });
      });
      el.querySelectorAll('.paper-finish__burst > *').forEach((piece, i) => {
        const b = flying[i];
        bring(piece, b, moveTo((b.x ?? 0) - (b.w ?? 0) / 2, b.y - (b.h ?? 0) / 2), 0);
      });
      el.querySelectorAll('.paper-finish__stay').forEach((piece, i) => bring(piece, staying[i], moveTo(0, 0), 1));
    } else if (phase === 'zoom') {
      const timing = { duration: ZOOM_OUT_MS, easing: EASE };
      add(find('.paper-finish__camera'), across(placed(zoom.world[0]), placed(zoom.world[1])), timing);
      add(find('.paper-finish__rider'), across(placed(zoom.traveller[0]), placed(zoom.traveller[1])), timing);
      if (scene.sky.span > 1) add(find('.paper-back__sky'), across(skyTransform(scene, zoom.top, steps, height), wholeSky(scene)), timing);
      // The open sky's things go back to where they started; the close-up layers stay where they are while they fade.
      scene.layers.forEach((layer, i) => {
        const place = (top: number) => moveTo(0, layerAt(layer, climbedAt(scene, top, steps, height)));
        add(find(`[data-layer="${i}"]`), across(place(zoom.top), place(layer.air ? pan.from : zoom.top)), timing);
      });
      el.querySelectorAll('.paper-piece--near').forEach((piece) => add(piece, [{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }], timing));
      // One set of layers gives way to the other early on: painting both is the zoom-out's biggest cost.
      add(find('.paper-back__close-up'), [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], timing);
      add(find('.paper-back__wide'), [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], timing);
      add(find('.paper-finish__steps'), fade(1, 0), timing);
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
  }, [scene, payoff, traveller, phase, settle, steps, width, height, pan, zoom, going, flying, staying]);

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
  const [, far] = zoom.traveller;
  const words = wordsBox(width, height, scene.direction === 'up' ? { feet: far.y } : { head: far.y - traveller.height * far.scale });
  const seat = layout.rest(steps);
  const [near, small] = zoom.world;
  // The open sky beside the world's top.
  const open = { width: `calc(50% - ${scene.stars.half * small.scale + 8}px)`, height: Math.min(270, height * (scene.stars.down ?? 0.3)), backgroundImage: background('sky-stars') };
  const finishing = phase !== 'waiting' && phase !== 'pan';
  const top = scene.top[wide ? 'wide' : finishing ? 'finish' : 'start'];

  return (
    <div
      ref={root}
      className={`paper-finish${pictures.arrived ? ' paper-page--ready' : ''}${ambient ? ' paper-page--ambient' : ' paper-page--still'}${phase === 'payoff' || wide ? ' paper-finish--wide' : ''}${phase === 'payoff' ? ' paper-finish--ahead' : ''}${landed ? ' paper-finish--landed' : ''}`}
      style={{ ...sceneStyle(scene), backgroundColor: `var(${top})` }}
      data-phase={phase}
      data-motion={tier}
      aria-hidden="true"
    >
      {view && (
        <>
          <PaperBackdrop scene={scene} steps={steps} step={steps} tier="still" zoomed={wide} view={view} pictures={pictures} scroller={fixed} restTop={wide ? pan.from : zoom.top} />
          <div className="paper-finish__camera" style={{ height: layout.height, transform: wide ? placed(small) : placed(near), '--paper-scale': small.scale } as CSSProperties}>
            <Track scene={scene} steps={steps} step={steps} pictures={pictures} />
            <div className="paper-finish__steps" style={{ opacity: wide ? 0 : 1 }}>
              <Steps scene={scene} steps={steps} step={steps} pictures={pictures} quiet />
            </div>
            {finishing &&
              staying.map((piece, i) => (
                <div key={i} className="paper-finish__stay" style={{ transformOrigin: `calc(50% + ${piece.x ?? 0}px) ${piece.y + (piece.h ?? pictures.size(piece.pic).height)}px` }}>
                  <PieceArt piece={piece} pictures={pictures} />
                </div>
              ))}
          </div>
          {(phase === 'waiting' || phase === 'pan' || phase === 'payoff') && (
            <div className="paper-front paper-finish__passers">
              {going.map((p, i) => {
                const { x, y } = passerAt(p, zoom.top, width, height);
                const close = isClose(p);
                // Kept, not drawn, when a level drops it: the others' animations go on.
                return (
                  <div key={i} className="paper-passer" hidden={close && tier !== 'full'} style={{ width: p.w, height: p.h, transform: moveTo(x - p.w / 2, y - p.h / 2) }}>
                    <PasserArt idle={ambient ? p.idle : undefined} flip={p.flip} picture={background(p.pic)} />
                  </div>
                );
              })}
            </div>
          )}
          {phase === 'payoff' && flying.length > 0 && (
            <div className="paper-finish__burst" style={{ top: zoom.traveller[0].y, marginLeft: zoom.traveller[0].x }}>
              {flying.map((b, i) => (
                <div key={i} className="paper-passer" style={{ width: b.w, height: b.h, opacity: 0 }}>
                  <PasserArt idle={ambient ? b.idle : undefined} flip={b.flip} picture={background(b.pic)} />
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
          <div className="paper-finish__rider" style={{ transform: placed(zoom.traveller[wide ? 1 : 0]) }}>
            <div className="paper-finish__seat" style={{ transform: moveTo(-seat.x, -seat.y) }}>
              <Traveller scene={scene} steps={steps} step={steps} tier={tier} pictures={pictures} badge={avatar} place={finishing ? 'finish' : 'way'} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Fetches a paper finish's art while the question is up, and holds its pictures decoded for it. If it can't be had, the finish deals with that. */
export function FinishPictures({ theme, tier }: { theme: JourneyId; tier: Tier }) {
  const [art, setArt] = useState<PaperArt | null>(null);
  useEffect(() => {
    let gone = false;
    loadPaper(theme).then(
      (loaded) => {
        if (!gone) setArt(loaded);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [theme]);
  return art && <HeldPictures art={art} tier={tier} />;
}

function HeldPictures({ art, tier }: { art: PaperArt; tier: Tier }) {
  const [wanted] = useState(() => finishPictures(art, tier));
  usePictures(art, wanted);
  return null;
}
