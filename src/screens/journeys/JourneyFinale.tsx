import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FINALE_FLOURISH_START_MS, FINALE_GLIDE_MS, finaleAfterSlow, type FinalePhase, type FinalePlan } from '../../journeys/finale';
import { finaleGlide } from '../../journeys/finaleGlide';
import type { ResolvedJourney } from '../../journeys/resolve';
import { isPaper, SCENE_LAYERS, layerTravel, sceneForJourney, stepShift, type SceneLayer } from '../../journeys/scene';
import { FRESH_SCENE_BUDGET, sceneFrame } from '../../journeys/sceneBudget';
import { decorRank } from '../../staircase/drawBudget';
import { ArtFailed } from './ArtFailed';
import './journeyScene.css';
import './journeyFinale.css';
import { SCENE_ART } from './sceneArt';
import { browserFrameHost, frameSampler } from './sceneFrames';
import { readJourneySlow } from './sceneMotionDev';
import { placeLayers } from './sceneScroll';

interface JourneyFinaleProps {
  /** The finished journey (the completed record's, resolved by theme). */
  journey: ResolvedJourney;
  /** The reader's avatar (the paper Redwood's squirrel wears it). */
  avatar?: string;
  plan: FinalePlan;
  phase: FinalePhase;
  /** The scene's art has rendered in all three layers. */
  onReady: () => void;
  /** Slow frames would take the scene to None: end the finale (the scene stays, finished). */
  onSlow: () => void;
  /** This journey has no scene after all: no finale. */
  onMissing: () => void;
}

/** Redwood Tree's, in cut paper: a chunk of its own, so the other journeys never load it. */
const PaperFinale = lazy(() => import('./paper/PaperFinale'));

/** A finished journey's finale: its drawn scene's, or its paper one's (by theme, at any length). */
export default function JourneyFinale(props: JourneyFinaleProps): ReactNode {
  if (!isPaper(props.journey)) return <SceneFinale {...props} />;
  const { phase, onMissing } = props;
  return (
    <div className={`journey-finale${phase === 'waiting' ? ' journey-finale--waiting' : ' journey-finale--shown'}`} aria-hidden="true">
      <ArtFailed where="celebration" onFail={onMissing}>
        <Suspense fallback={null}>
          <PaperFinale {...props} />
        </Suspense>
      </ArtFailed>
    </div>
  );
}

/**
 * The journey finale's scene (1.27.0; src/journeys/finale.ts, docs/journeys.md "Finale"), inside
 * the celebration's dialog and filling it: the theme's three layers at the finish end (stepShift
 * of the last step) and, with motion, the journey screen's settle from FINALE_APPROACH_STEPS
 * before it: a transform on each layer's inner box, on layers that already have their own
 * compositor layer. Ambient loops only at Full and only while the finale plays (they stop when the
 * party starts). Slow frames lower it as on the journey screen (sceneBudget.ts): Full → Reduced
 * drops the loops; reaching None ends the finale (never a freeze mid-glide). Decorative: hidden
 * from screen readers. Its own lazy chunk; the art is the journey screen's (sceneArt.ts).
 */
function SceneFinale({ journey, plan, phase, onReady, onSlow, onMissing }: JourneyFinaleProps) {
  const { theme, steps, isCustom, direction } = journey;
  const config = useMemo(() => sceneForJourney({ theme, steps, isCustom }), [theme, steps, isCustom]);
  const Art = SCENE_ART[theme];
  const glide = plan.mode === 'glide';
  const layerBoxes = useRef<(HTMLDivElement | null)[]>([]);
  const inners = useRef<(HTMLDivElement | null)[]>([]);
  const [loopsOff, setLoopsOff] = useState(false);
  // The theme's flourish (1.29.0) starts near the end of the glide (journeyFinale.css).
  const [flourish, setFlourish] = useState(false);
  const onSlowRef = useRef(onSlow);
  useEffect(() => {
    onSlowRef.current = onSlow;
  });

  // Ready once every layer's art has rendered (all three come from the same chunk).
  const ready = useRef(new Set<SceneLayer>());
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });
  const layerReady = useCallback((layer: SceneLayer) => {
    ready.current.add(layer);
    if (ready.current.size === SCENE_LAYERS.length) onReadyRef.current();
  }, []);

  // Before the first paint: each layer at the finish end, and (gliding) its inner box where the
  // approach starts, so nothing jumps when it starts.
  useLayoutEffect(() => {
    if (!config) return;
    const boxes = layerBoxes.current.filter((box): box is HTMLDivElement => box !== null);
    placeLayers(
      boxes,
      SCENE_LAYERS.map((layer) => layerTravel(config, layer)),
      stepShift(steps, steps, direction),
    );
    if (!glide) return;
    const offsets = finaleGlide(steps, direction, config);
    SCENE_LAYERS.forEach((layer, i) => {
      const inner = inners.current[i];
      if (!inner) return;
      inner.style.transition = 'none';
      inner.style.willChange = 'transform';
      inner.style.transform = `translate3d(0, ${offsets[layer].toFixed(1)}px, 0)`;
    });
  }, [config, steps, direction, glide]);

  // The glide, once the finale plays: back to the finish end over --duration-finale-glide.
  useEffect(() => {
    if (phase !== 'playing' || !glide) return;
    const layers = inners.current.filter((inner): inner is HTMLDivElement => inner !== null);
    void layers[0]?.getBoundingClientRect();
    const raf = requestAnimationFrame(() => {
      for (const inner of layers) {
        inner.style.transition = 'transform var(--duration-finale-glide) ease-in-out';
        inner.style.transform = 'translate3d(0, 0, 0)';
      }
    });
    const settled = window.setTimeout(() => {
      for (const inner of layers) inner.style.willChange = '';
    }, FINALE_GLIDE_MS + 100);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settled);
    };
  }, [phase, glide]);

  useEffect(() => {
    if (phase !== 'playing' || !glide) return;
    const timer = window.setTimeout(() => setFlourish(true), FINALE_FLOURISH_START_MS);
    return () => window.clearTimeout(timer);
  }, [phase, glide]);

  // The party (however the finale ended): the finished picture at once, nothing left moving.
  useEffect(() => {
    if (phase !== 'party') return;
    const layers = inners.current.filter((inner): inner is HTMLDivElement => inner !== null);
    for (const inner of layers) {
      inner.style.transition = 'none';
      inner.style.transform = '';
      inner.style.willChange = '';
    }
  }, [phase]);

  // Slow devices: measured while the finale plays, the journey screen's rule (sceneBudget.ts).
  useEffect(() => {
    if (phase !== 'playing' || !glide) return;
    let budget = FRESH_SCENE_BUDGET;
    let shown = plan.level;
    const pretendSlow = readJourneySlow();
    const sampler = frameSampler(browserFrameHost(), (dt) => {
      budget = sceneFrame(budget, dt, shown, pretendSlow);
      if (decorRank(budget.cap) >= decorRank(shown)) return;
      shown = budget.cap;
      const next = finaleAfterSlow(shown);
      if (next === 'loops-off') setLoopsOff(true);
      if (next === 'end') {
        sampler.stop();
        onSlowRef.current();
      }
    });
    sampler.keepAlive(plan.partyAtMs);
    return () => sampler.stop();
  }, [phase, glide, plan]);

  const missing = !config || !Art;
  useEffect(() => {
    if (missing) onMissing();
  }, [missing, onMissing]);

  if (missing) return null;
  const loops = plan.loops && !loopsOff && phase === 'playing';
  return (
    <div
      className={`journey-finale${phase === 'waiting' ? ' journey-finale--waiting' : ' journey-finale--shown'}${flourish && phase === 'playing' ? ' journey-finale--flourish' : ''}${phase === 'party' ? ' journey-finale--party' : ''}${glide ? '' : ' journey-finale--still'}`}
      aria-hidden="true"
    >
      <div className={`journey-scene journey-scene--${theme} journey-scene--finale${loops ? ' journey-scene--loops' : ''}`} data-motion={loops ? 'full' : phase === 'playing' && glide ? 'reduced' : 'none'}>
        {SCENE_LAYERS.map((layer, i) => (
          <div
            key={layer}
            ref={(el) => {
              layerBoxes.current[i] = el;
            }}
            className={`journey-scene__layer journey-scene__layer--${layer}`}
            style={{ '--travel': `${layerTravel(config, layer)}px` } as CSSProperties}
          >
            <div
              ref={(el) => {
                inners.current[i] = el;
              }}
              className="journey-scene__inner"
            >
              <ArtFailed where="celebration" onFail={onMissing}>
                <Suspense fallback={null}>
                  <Art layer={layer} finale />
                  <Ready layer={layer} onReady={layerReady} />
                </Suspense>
              </ArtFailed>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Rendered next to a layer's art, so it mounts once the art has loaded. */
function Ready({ layer, onReady }: { layer: SceneLayer; onReady: (layer: SceneLayer) => void }) {
  useEffect(() => onReady(layer), [layer, onReady]);
  return null;
}
