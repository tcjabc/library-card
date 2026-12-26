import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FinalePhase, FinalePlan } from '../../../journeys/finale';
import {
  backdropAt,
  countFrame,
  FACTORS,
  FINALE_FIRST_HOP_MS,
  FINALE_HOP_EVERY_MS,
  FINALE_HOP_MS,
  finaleCamera,
  finaleStart,
  lowerTier,
  lowestStepIn,
  move,
  NO_FRAMES,
  stepTop,
  worldHeight,
  type Tier,
} from '../../../journeys/paperScene';
import type { ResolvedJourney } from '../../../journeys/resolve';
import { FRAME_BREAK_MS } from '../../../journeys/sceneBudget';
import { browserFrameHost, frameSampler } from '../sceneFrames';
import { readJourneySlow } from '../sceneMotionDev';
import { PaperBackdrop, PaperFront, Squirrel, StepDisc, Tree, type View } from './PaperRedwood';
import { finalePictures, noTree, usePictures } from './pictures';
import type { Scroller } from './usePaperFrames';
import './paper.css';
import './paperJourney.css';

interface PaperFinaleProps {
  journey: ResolvedJourney;
  /** The reader's avatar, on the squirrel's badge. */
  avatar?: string;
  plan: FinalePlan;
  phase: FinalePhase;
  /** The pictures are there. */
  onReady: () => void;
  /** Slow frames would take it to Still: end the finale (the picture stays, finished). */
  onSlow: () => void;
  /** There's no tree to show: no finale. */
  onMissing: () => void;
}

/**
 * Redwood Tree's finale in cut paper (docs/journeys.md, "Finale"), filling the celebration's dialog:
 * the finished tree's top, where the squirrel hops its last steps while the view climbs with it.
 * Everything rests in its finished place; the climb is an animation up to there, so however the
 * finale ends (skipped, slow, hidden) dropping it leaves the finished picture. Only transforms move.
 */
export default function PaperFinale({ journey: { steps }, avatar, plan, phase, onReady, onSlow, onMissing }: PaperFinaleProps) {
  const root = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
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

  const pictures = usePictures(view ? finalePictures(steps, view.height) : []);
  const missing = noTree(pictures);
  const ready = pictures.settled && !missing;
  useEffect(() => {
    if (missing) onMissing();
    else if (ready) onReady();
  }, [missing, ready, onMissing, onReady]);

  const playing = phase === 'playing' && plan.mode === 'glide';
  const start = finaleStart(steps);
  const [hops, setHops] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timers = Array.from({ length: steps - start }, (_, i) => window.setTimeout(() => setHops(i + 1), FINALE_FIRST_HOP_MS + i * FINALE_HOP_EVERY_MS));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [playing, steps, start]);
  const climbing = plan.mode === 'glide' && phase !== 'party';
  const step = climbing ? Math.min(steps, start + hops) : steps;

  // The climb: the view and the forest behind it, from the first hop to the last landing.
  const height = view?.height ?? 0;
  const { from, to } = useMemo(() => finaleCamera(steps, height), [steps, height]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!playing || !el || !height || from === to) return;
    const first = backdropAt(from, steps, height);
    const last = backdropAt(to, steps, height);
    const [far, near] = el.querySelectorAll('.paper-back__forest');
    const climbed = from - to;
    const glides: [Element | null | undefined, number, number][] = [
      [camera.current, -from, -to],
      [el.querySelector('.paper-back__sky'), first.sky, last.sky],
      // Without coming round to their repeat's start on the way.
      [far, last.far - climbed * FACTORS.far, last.far],
      [near, last.near - climbed * FACTORS.near, last.near],
      [el.querySelector('.paper-back__ground'), first.ground, last.ground],
    ];
    const duration = FINALE_FIRST_HOP_MS + (steps - start - 1) * FINALE_HOP_EVERY_MS + FINALE_HOP_MS;
    const running = glides.map(([piece, a, b]) => piece?.animate({ transform: [move(0, a), move(0, b)] }, { duration, easing: 'ease-in-out' }));
    return () => running.forEach((animation) => animation?.cancel());
  }, [playing, steps, start, height, from, to]);

  // Slow devices: the paper scenes' own limit (paperScene.countFrame). The loops go first; reaching
  // Still ends the finale.
  const [stilled, setStilled] = useState(false);
  const heard = useRef(onSlow);
  useEffect(() => {
    heard.current = onSlow;
  });
  useEffect(() => {
    if (!playing) return;
    let count = NO_FRAMES;
    let tier: Tier = plan.loops ? 'no-close' : 'no-ambient';
    const pretendSlow = readJourneySlow();
    const sampler = frameSampler(browserFrameHost(), (dt) => {
      if (dt > FRAME_BREAK_MS) return;
      const next = countFrame(count, dt, pretendSlow);
      count = next.count;
      if (!next.slow) return;
      tier = lowerTier(tier);
      setStilled(true);
      if (tier === 'still') {
        sampler.stop();
        heard.current();
      }
    });
    sampler.keepAlive(plan.partyAtMs);
    return () => sampler.stop();
  }, [playing, plan]);

  const loops = plan.loops && playing && !stilled;
  const tier: Tier = plan.mode !== 'glide' ? 'still' : loops ? 'no-close' : 'no-ambient';
  const fixed = useMemo(() => ({ current: { scrollTop: to, addEventListener: () => {}, removeEventListener: () => {} } satisfies Scroller }), [to]);
  const lowest = lowestStepIn(steps, from + height);
  return (
    <div ref={root} className={`paper-finale${ready ? ' paper-page--ready' : ''}${loops ? '' : ' paper-page--still'}`} data-motion={tier}>
      {view && (
        <>
          <PaperBackdrop steps={steps} step={steps} tier="still" zoomed={false} view={view} pictures={pictures} scroller={fixed} restTop={to} />
          <div ref={camera} className="paper-finale__camera" style={{ height: worldHeight(steps), transform: move(0, -to) }}>
            <Tree steps={steps} step={steps} pictures={pictures} lowest={lowest} />
            <ol className="paper-steps" style={{ top: stepTop(steps, steps) }}>
              {Array.from({ length: steps - lowest + 1 }, (_, i) => steps - i).map((i) => (
                <li key={i} className="paper-step paper-step--read">
                  <StepDisc step={i} read pictures={pictures} />
                </li>
              ))}
            </ol>
            <Squirrel steps={steps} step={step} tier={climbing ? tier : 'still'} picture={pictures.background('squirrel')} badge={avatar} hopMs={FINALE_HOP_MS} />
          </div>
          <PaperFront steps={steps} tier={tier} zoomed={false} view={view} pictures={pictures} scroller={fixed} kind="butterflies" />
        </>
      )}
      <div className="paper-dim" aria-hidden="true" />
    </div>
  );
}
