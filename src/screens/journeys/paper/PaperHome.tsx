import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { visitTier, type PaperScene } from '../../../journeys/paperScene';
import { useStackDecor } from '../../../staircase/decorSetting';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { homePictures } from './homePictures';
import { PaperBackdrop, Traveller, type View } from './PaperScenery';
import { sceneStyle } from './paperStyle';
import { usePictures, type PaperArt } from './pictures';
import type { Scroller } from './usePaperFrames';
import './paper.css';
import './paperJourney.css';

/**
 * A child's home in the scene of their journey (docs/journeys.md, "Home"): what's behind the track where
 * they are now, still, across the whole screen; and the journey's traveller, wearing the reader's face, on
 * the My Journey tag. The same pictures and pieces as the journey screen (nothing of its own to download).
 */
interface HomeProps {
  art: PaperArt;
  steps: number;
  step: number;
}

/** Home doesn't scroll its scene. */
const HELD: { current: Scroller } = { current: { scrollTop: 0, addEventListener: () => {}, removeEventListener: () => {} } };

export function HomeBackdrop({ art, steps, step }: HomeProps) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const pictures = usePictures(art, homePictures(art.scene, steps).behind);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = el;
      setView((v) => (v?.width === width && v.height === height ? v : { width, height }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className={`hub__scene paper-page--still${pictures.settled ? ' paper-page--ready' : ''}`} style={sceneStyle(art.scene)} aria-hidden="true">
      {view && <PaperBackdrop scene={art.scene} steps={steps} step={step} tier="still" zoomed={false} view={view} pictures={pictures} scroller={HELD} />}
      <div className="paper-dim" />
    </div>
  );
}

/** Standing on a tag: no flame under the rocket, which would be over the words. */
const atRest = (scene: PaperScene): PaperScene => ({ ...scene, traveller: { ...scene.traveller, art: scene.traveller.art.filter((art) => art.idle !== 'flicker') } });

export function HomeTraveller({ art, steps, step, avatar }: HomeProps & { avatar: string }) {
  const scene = useMemo(() => atRest(art.scene), [art.scene]);
  const { tier } = visitTier(useStackDecor(), 'full', useReducedMotion());
  const pictures = usePictures(art, homePictures(scene, steps).traveller);
  const stage = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  const { box } = scene.traveller;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    // As big as it is on its journey, or as small as the stage needs.
    const fit = () => setScale(Math.min(1, el.offsetHeight / -box.y));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [box.y]);
  const { x, y } = scene.layout(steps).rest(step);
  return (
    <span ref={stage} className="hub__traveller" aria-hidden="true">
      {pictures.settled && (
        <span className="hub__traveller-place" style={{ transform: `scale(${scale}) translate(${-x}px, ${-y}px)` }}>
          <Traveller scene={scene} steps={steps} step={step} tier={tier} pictures={pictures} badge={avatar} />
        </span>
      )}
    </span>
  );
}
