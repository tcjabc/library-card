import { lazy, Suspense, useLayoutEffect, useRef, type ComponentType, type CSSProperties, type RefObject } from 'react';
import { getJourney, stageAt } from '../../../journeys/journeys';
import { customTravel, layerOffset, layerTransform, layerTravel, SCENE_LAYERS, SCENES, stepShift } from '../../../journeys/scene';
import { strings } from '../../../strings';
import { journeyStyle } from '../journeyStyle';
import type { SceneArtProps } from '../scenes/art';
import '../journeys.css';
import '../journeyScene.css';

/**
 * Today's Redwood Tree with pretend steps, to compare with the paper one (#/dev/redwood). The real
 * art, layers and track styles, without the journey screen's data: JourneyScene remembers the step it
 * last showed for a reader, and this page has none.
 */

const nothing: { default: ComponentType<SceneArtProps> } = { default: () => null };
const Art = lazy<ComponentType<SceneArtProps>>(() => import('../scenes/RedwoodTreeScene').catch(() => nothing));
const journey = getJourney('redwood_tree')!;
const base = SCENES.redwood_tree!;

export function TodayRedwood({ steps, step, loops, still, scroller }: { steps: number; step: number; loops: boolean; still: boolean; scroller: RefObject<HTMLDivElement | null> }) {
  const layers = useRef<HTMLDivElement>(null);
  const config = steps === journey.steps ? base : { ...base, travel: customTravel(steps) };
  const travels = SCENE_LAYERS.map((layer) => layerTravel(config, layer));
  const key = travels.join(' ');

  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const range = box.scrollHeight - box.clientHeight;
      const shift = still || range <= 0 ? stepShift(step, steps, 'up') : box.scrollTop / range;
      key.split(' ').forEach((travel, i) => {
        const el = layers.current?.children[i] as HTMLElement | undefined;
        if (el) el.style.transform = layerTransform(layerOffset(shift, Number(travel)));
      });
    };
    const heard = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    place();
    if (still) return;
    box.addEventListener('scroll', heard, { passive: true });
    return () => {
      box.removeEventListener('scroll', heard);
      cancelAnimationFrame(frame);
    };
  }, [key, still, step, steps, scroller]);

  const t = strings.journey;
  return (
    <div className="journey-page--scene paper-today" style={journeyStyle(journey)}>
      <div ref={layers} className={`journey-scene journey-scene--redwood_tree${loops ? ' journey-scene--loops' : ''}`} aria-hidden="true">
        {SCENE_LAYERS.map((layer, i) => (
          <div key={layer} className={`journey-scene__layer journey-scene__layer--${layer}`} style={{ '--travel': `${travels[i]}px` } as CSSProperties}>
            <div className="journey-scene__inner">
              <Suspense fallback={null}>
                <Art layer={layer} />
              </Suspense>
            </div>
          </div>
        ))}
      </div>
      <ol className="journey-track" reversed>
        <li className="journey-track__end journey-track__end--finish">
          <span className="journey-track__end-emoji" aria-hidden="true">
            🏁
          </span>
          <span>{t.finishUp}</span>
        </li>
        {Array.from({ length: steps }, (_, i) => steps - i).map((i) => (
          <li key={i} data-step={i} className={`journey-step${i <= step ? ' journey-step--filled' : ''}${i === step ? ' journey-step--current' : ''}`} aria-current={i === step ? 'step' : undefined}>
            <span className="journey-step__stage">{steps === journey.steps ? stageAt(journey, i) : null}</span>
            <span className="journey-step__dot">{i === step ? <Marker /> : i}</span>
            <span className="journey-step__cover" />
          </li>
        ))}
        <li className="journey-track__end" data-step={0}>
          {step === 0 && <Marker />}
          <span>{t.start}</span>
        </li>
      </ol>
    </div>
  );
}

const Marker = () => (
  <span className="journey-avatar" aria-hidden="true">
    🐿️
  </span>
);
