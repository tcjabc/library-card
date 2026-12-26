import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  addFrame,
  climbStops,
  DUSK_MS,
  FOREST_FACTORS,
  panCamera,
  panMs,
  partAt,
  passesBy,
  repeatStops,
  STARS_MS,
  startPart,
  WORDS_AFTER_MS,
  WORDS_MS,
  wordsBox,
  ZOOM_OUT_MS,
  zoomPlan,
  type MovePart,
  type MoveRun,
  type PartFrames,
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
import { TWINKLES, type Pictures } from './pictures';
import type { Scroller } from './usePaperFrames';
import './paper.css';
import './paperJourney.css';
import './paperMoves.css';

/** The scene stands still this long first, so its first drawing isn't timed (ms). */
const SETTLE_MS = 600;
const EASE = 'ease-in-out';
/** A pretend reader, on the squirrel's badge. */
const BADGE = '🦊';

export type Move = 'pan' | 'zoom';

interface PaperMovesProps {
  move: Move;
  steps: number;
  /** The level it starts at, and whether slow frames lower it (Auto). */
  tier: Tier;
  auto: boolean;
  view: View;
  /** The bar's height, kept clear above the zoomed-out tree (px). */
  bar: number;
  pictures: Pictures;
  /** It's over: each part's frames, or none when the page was hidden part-way. */
  onDone: (parts: Omit<MoveRun, 'id'>[]) => void;
}

const stops = (list: readonly Stop[]): Keyframe[] => list.map((s) => ({ offset: s.offset, transform: moveTo(s.x, s.y) }));
const placed = ({ y, scale }: Placed) => `translate3d(0, ${y}px, 0) scale(${scale})`;

/**
 * The finish flow's pan and zoom-out, roughly, for #/dev/redwood to time (docs/journeys-paper-plan.md,
 * "The finish flow"). As in PaperFinale.tsx everything rests in its finished place and the move is an
 * animation up to there; only transforms and opacity change, all from one start. It plays once: a new
 * run is a new one of these.
 */
export function PaperMoves({ move, steps, tier: first, auto, view, bar, pictures, onDone }: PaperMovesProps) {
  const root = useRef<HTMLDivElement>(null);
  const { width, height } = view;
  const [tier, setTier] = useState(first);
  const [phase, setPhase] = useState<'playing' | 'landed' | 'done'>(first === 'still' ? 'done' : 'playing');
  const pan = useMemo(() => panCamera(steps, height), [steps, height]);
  const zoom = useMemo(() => zoomPlan(steps, height, bar), [steps, height, bar]);
  const going = useMemo(() => (move === 'pan' ? passers(steps).filter((p) => passesBy(p, pan.from, pan.to, width, height)) : []), [move, steps, pan, width, height]);

  const heard = useRef(onDone);
  useEffect(() => {
    heard.current = onDone;
  });

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const size = { steps, width, height };
    if (first === 'still') {
      const none = { average: null, slowest: null, from: first, to: first, ...size };
      heard.current((move === 'pan' ? (['pan'] as const) : (['zoom', 'stars'] as const)).map((part) => ({ part, ...none })));
      return;
    }

    const running: Animation[] = [];
    const add = (piece: Element | null | undefined, frames: Keyframe[], timing: KeyframeAnimationOptions) => {
      if (piece) running.push(piece.animate(frames, { fill: 'backwards', ...timing }));
    };
    const find = (name: string) => el.querySelector(name);
    const [far, near] = el.querySelectorAll('.paper-back__forest');
    const across = (a: string, b: string): Keyframe[] => [{ transform: a }, { transform: b }];
    if (move === 'pan') {
      const timing = { duration: panMs(steps), easing: EASE };
      const [low, high] = [backdropAt(pan.from, steps, height), backdropAt(pan.to, steps, height)];
      add(find('.paper-move__camera'), across(moveTo(0, -pan.from), moveTo(0, -pan.to)), timing);
      add(find('.paper-back__sky'), across(moveTo(0, low.sky), moveTo(0, high.sky)), timing);
      [far, near].forEach((forest, i) => add(forest, stops(repeatStops(pan.from, pan.to, steps, height, FOREST_FACTORS[i])), timing));
      // Not the backdrop's own limit, which it reaches part-way: the same place once it's out of view.
      add(find('.paper-back__ground'), across(moveTo(0, low.ground), moveTo(0, (pan.from - pan.to) * FACTORS.near)), timing);
      const climb = climbStops(steps);
      add(find('.paper-squirrel'), stops(climb.body), timing);
      for (const name of ['.paper-squirrel__turn', '.paper-badge__face']) add(find(name), climb.facing.map(({ offset, side }) => ({ offset, transform: `scaleX(${side})` })), timing);
      el.querySelectorAll('.paper-passer').forEach((piece, i) => {
        const p = going[i];
        const at = (top: number) => {
          const { x, y } = passerAt(p, top, width, height);
          return moveTo(x - p.size / 2, y - p.size / 2);
        };
        add(piece, across(at(pan.from), at(pan.to)), timing);
      });
    } else {
      const timing = { duration: ZOOM_OUT_MS, easing: EASE };
      const start = backdropAt(zoom.top, steps, height);
      const fade = (a: number, b: number): Keyframe[] => [{ opacity: a }, { opacity: b }];
      add(find('.paper-move__camera'), across(placed(zoom.tree[0]), placed(zoom.tree[1])), timing);
      add(find('.paper-move__rider'), across(placed(zoom.squirrel[0]), placed(zoom.squirrel[1])), timing);
      add(find('.paper-back__sky'), across(moveTo(0, start.sky), moveTo(0, 0)), timing);
      add(find('.paper-back__close-up'), fade(1, 0), timing);
      add(find('.paper-back__wide'), fade(0, 1), timing);
      add(find('.paper-steps'), fade(1, 0), timing);
      add(find('.paper-move__dusk'), fade(0, 1), { duration: DUSK_MS, delay: ZOOM_OUT_MS, easing: EASE });
      add(find('.paper-move__stars'), fade(0, 1), { duration: WORDS_MS, delay: ZOOM_OUT_MS + WORDS_AFTER_MS, easing: 'ease-out' });
    }
    running.forEach((animation) => animation.pause());

    let level: Tier = first;
    let count = NO_FRAMES;
    let elapsed = 0;
    let over = false;
    const parts = new Map<MovePart, PartFrames>();
    const pretendSlow = readJourneySlow();
    const finish = (hidden = false) => {
      if (over) return;
      over = true;
      sampler.stop();
      running.forEach((animation) => animation.cancel());
      setPhase('done');
      heard.current(
        hidden ? [] : [...parts].map(([part, f]) => ({ part, average: f.ms / f.frames, slowest: f.slowest, from: f.from, to: f.to, ...size })),
      );
    };
    const total = move === 'pan' ? panMs(steps) : ZOOM_OUT_MS + STARS_MS;
    const sampler = frameSampler(browserFrameHost(), (dt) => {
      elapsed += dt;
      const part = partAt(move, elapsed);
      const before = parts.get(part) ?? startPart(level);
      if (dt <= FRAME_BREAK_MS && auto) {
        const next = countFrame(count, dt, pretendSlow);
        count = next.count;
        if (next.slow) {
          level = lowerTier(level);
          setTier(level);
        }
      }
      parts.set(part, addFrame(before, dt, level));
      if (elapsed >= total || level === 'still') finish();
    });
    const begin = window.setTimeout(() => {
      running.forEach((animation) => animation.play());
      sampler.keepAlive(total * 4);
      if (move === 'zoom') running[0].finished.then(() => !over && setPhase('landed')).catch(() => {});
    }, SETTLE_MS);
    const hide = () => document.hidden && finish(true);
    document.addEventListener('visibilitychange', hide);
    return () => {
      over = true;
      window.clearTimeout(begin);
      document.removeEventListener('visibilitychange', hide);
      sampler.stop();
      running.forEach((animation) => animation.cancel());
    };
  }, [move, steps, first, auto, width, height, pan, zoom, going]);

  const rest = move === 'pan' ? pan.to : worldHeight(steps) - height;
  const fixed = useMemo(() => ({ current: { scrollTop: rest, addEventListener: () => {}, removeEventListener: () => {} } satisfies Scroller }), [rest]);
  const ambient = tier === 'full' || tier === 'no-close';
  const { background } = pictures;
  const landed = phase !== 'playing';
  const words = wordsBox(width, height, zoom.squirrel[1].y);
  const squirrel = <Squirrel steps={steps} step={steps} tier={tier} picture={background('squirrel')} badge={BADGE} />;
  const seat = restingPlace(steps, steps);
  const [, small] = zoom.tree;
  // The sky beside the crown, down to where the forest starts.
  const open = { width: `calc(50% - ${230 * small.scale + 8}px)`, height: Math.min(270, height * 0.3), backgroundImage: background('sky-stars') };

  return (
    <div ref={root} className={`paper-move paper-page--ready${ambient ? '' : ' paper-page--still'}`} data-phase={phase} data-motion={tier} aria-hidden="true">
      <PaperBackdrop steps={steps} step={steps} tier="still" zoomed={move === 'zoom'} view={view} pictures={pictures} scroller={fixed} restTop={move === 'pan' ? pan.to : zoom.top} />
      <div
        className={`paper-move__camera${move === 'zoom' ? ' paper-move__camera--wide' : ''}${move === 'zoom' && landed ? ' paper-move__camera--landed' : ''}`}
        style={{ height: worldHeight(steps), transform: move === 'pan' ? moveTo(0, -pan.to) : placed(small), '--paper-scale': small.scale } as CSSProperties}
      >
        <Tree steps={steps} step={steps} pictures={pictures} />
        <ol className="paper-steps" style={{ top: stepTop(steps, steps) }}>
          {Array.from({ length: steps }, (_, i) => steps - i).map((i) => (
            <li key={i} className="paper-step paper-step--read">
              <StepDisc step={i} read pictures={pictures} />
            </li>
          ))}
        </ol>
        {move === 'pan' && squirrel}
      </div>
      {move === 'pan' && (
        <div className="paper-front">
          {going.map((p, i) => {
            const { x, y } = passerAt(p, pan.to, width, height);
            const close = p.factor === FACTORS.close;
            // Kept, not drawn, when a level drops it: the others' animations go on.
            const gone = tier === 'still' || (close && tier !== 'full');
            return (
              <div key={i} className="paper-passer" hidden={gone} style={{ width: p.size, height: p.size, transform: moveTo(x - p.size / 2, y - p.size / 2) }}>
                <div className={`paper-art paper-passer__art${ambient && !close ? ' paper-passer__art--flutter' : ''}`} style={{ backgroundImage: background(p.kind) }} />
              </div>
            );
          })}
        </div>
      )}
      {move === 'zoom' && (
        <>
          <div className="paper-move__dusk" />
          <div className="paper-move__stars">
            <div className="paper-move__sky-stars" style={{ ...open, left: 0 }} />
            <div className="paper-move__sky-stars" style={{ ...open, right: 0 }} />
            <div
              className="paper-art paper-move__words"
              style={{ width: words.width, height: words.height, top: words.top, marginLeft: -words.width / 2, backgroundImage: background('well-done') }}
            >
              {landed &&
                ambient &&
                TWINKLES.map(([x, y], i) => (
                  <span
                    key={i}
                    className="paper-art paper-move__twinkle"
                    style={{ left: `${x * 100}%`, top: `${y * 100}%`, backgroundImage: background('twinkle'), animationDelay: `${WORDS_AFTER_MS + ((i * 5) % TWINKLES.length) * 170}ms` }}
                  />
                ))}
            </div>
          </div>
          <div className="paper-move__rider" style={{ transform: placed(zoom.squirrel[1]) }}>
            <div className="paper-move__seat" style={{ transform: moveTo(-seat.x, -seat.y) }}>
              {squirrel}
            </div>
          </div>
        </>
      )}
      <div className="paper-dim" />
    </div>
  );
}
