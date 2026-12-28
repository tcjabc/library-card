import { use, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { ResolvedJourney } from '../../../journeys/resolve';
import { readSeenStep, settleFrom, writeSeenStep } from '../../../journeys/journeySeen';
import { layoutOf, lowerTier, STEP, visitTier, type Beside, type Tier } from '../../../journeys/paperScene';
import { useStackDecor } from '../../../staircase/decorSetting';
import { strings } from '../../../strings';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { publishSceneMotion, useJourneySlow, type SceneStep } from '../sceneMotionDev';
import { loadPaper } from './loadPaper';
import { PaperBackdrop, PaperFront, StepNumber, Track, Traveller, type View } from './PaperScenery';
import { rowPlace, sceneStyle, stepOrder } from './paperStyle';
import { noTrack, pictureNames, usePictures, type PaperArt } from './pictures';
import { usePaperFrames, type Scroller } from './usePaperFrames';
import './paper.css';
import './paperJourney.css';

/** What a step's row says and shows, worked out by the journey screen (the plain track shows the same). */
export interface StepRow {
  label: string;
  stage: string | null;
  /** The cover of the book that filled it. */
  cover: ReactNode;
  filled: boolean;
  current: boolean;
}

export interface PaperJourneyProps {
  journey: ResolvedJourney;
  progress: number;
  readerId: string;
  /** The reader's journey record (its seen step is kept per record). */
  recordId: string;
  avatar: string;
  /** The track's name for screen readers. */
  label: string;
  row: (step: number) => StepRow;
  /** There's no track to show (its pictures can't be had): the screen shows its plain track instead. */
  onFail: () => void;
}

/** The traveller moves to a new step this long after the pictures are up… */
const HOP_AFTER_MS = 300;
/** …or is simply there, if they still aren't by now. */
const HOP_WAIT_MS = 4000;

const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** The page's own scroll, measured from the top of the world. The world's place is read when the page's size changes, never while scrolling. */
function usePageScroller(back: RefObject<HTMLElement | null>, world: RefObject<HTMLElement | null>, track: RefObject<HTMLElement | null>): { scroller: RefObject<Scroller>; view: View | null } {
  const [view, setView] = useState<View | null>(null);
  const worldTop = useRef(0);
  const scroller = useRef<Scroller>({
    get scrollTop() {
      return window.scrollY - worldTop.current;
    },
    addEventListener: (type, listener, options) => window.addEventListener(type, listener, options),
    removeEventListener: (type, listener) => window.removeEventListener(type, listener),
  });
  useLayoutEffect(() => {
    const backdrop = back.current;
    const page = world.current?.closest('main');
    if (!backdrop || !page) return;
    const measure = () => {
      if (world.current) worldTop.current = world.current.getBoundingClientRect().top + window.scrollY;
      // The backdrop is as tall as the large viewport, so a phone's browser bar sliding away changes nothing.
      const { offsetWidth: width, offsetHeight: height } = backdrop;
      const middle = track.current?.getBoundingClientRect();
      const centre = middle && Math.round(middle.left + middle.width / 2);
      setView((v) => (v?.width === width && v.height === height && v.centre === centre ? v : { width, height, centre }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(backdrop);
    watch.observe(page);
    return () => watch.disconnect();
  }, [back, world, track]);
  return { scroller, view };
}

/** A stage label longer than this starts a little nearer the track, to fit a narrow phone. */
const LONG_LABEL = 15;

/** Where something beside a step's number goes in its row. */
const beside = ({ x, y, side, middle }: Beside): CSSProperties => ({ top: STEP / 2 + y, [side > 0 ? 'left' : 'right']: `calc(50% + ${x}px)`, ...(middle && { transform: 'translateX(-50%)' }) });

const near = (at: Beside, label: string): Beside => (label.length > LONG_LABEL && !at.middle ? { ...at, x: at.x - 22 } : at);

/** A journey's screen in cut paper, once its own art is here. */
export default function PaperJourney(props: PaperJourneyProps) {
  return <PaperTrack {...props} art={use(loadPaper(props.journey.theme))} />;
}

/**
 * A journey's screen in cut paper (docs/journeys.md, "Paper art"): the track runs through its world, one
 * stretch a book, scrolled by the page itself. Back to front: what's far behind, the world, what passes
 * by, the track (numbers, covers, stage labels, the traveller with the reader's avatar), what passes
 * close, and dark mode's sheet. Its motion is at most what the Sky decoration setting allows; slow
 * frames lower it for this visit only.
 */
export function PaperTrack({ art, journey, progress, readerId, recordId, avatar, label, row, onFail }: PaperJourneyProps & { art: PaperArt }) {
  const { scene } = art;
  const { theme, steps } = journey;
  const t = strings.journey;
  const back = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const here = useRef<HTMLLIElement>(null);
  const { scroller, view } = usePageScroller(back, world, track);
  const pictures = usePictures(art, pictureNames(art, false));
  const setting = useStackDecor();
  const reduced = useReducedMotion();
  const pretendSlow = useJourneySlow();

  // This visit's level: slow frames lower it, never back up; the setting itself is never changed.
  const [visit, setVisit] = useState<{ allowed: Tier; lowered: readonly SceneStep[] }>({ allowed: 'full', lowered: [] });
  const { tier, why } = visitTier(setting, visit.allowed, reduced);
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  const onFrames = useCallback(
    (_average: number, slow: boolean) => {
      const next = lowerTier(tier);
      if (!slow || next === tier) return;
      const step: SceneStep = { from: tier, to: next, atMs: Math.round(performance.now() - openedAt.current) };
      setVisit((v) => ({ allowed: next, lowered: [...v.lowered, step] }));
    },
    [tier],
  );
  usePaperFrames({ scroller, tier, settled: pictures.settled, pretendSlow, onFrames });
  useEffect(() => {
    publishSceneMotion({ journeyId: theme, level: tier, why, setting, cap: visit.allowed, steps: visit.lowered });
  }, [theme, tier, why, setting, visit]);

  const failed = noTrack(art, pictures);
  useEffect(() => {
    if (failed) onFail();
  }, [failed, onFail]);

  // The settle, as a move: once per step change since this reader last saw the screen (the seen step
  // is recorded either way), from the step last seen, when the pictures are up.
  const [from] = useState(() => settleFrom(readSeenStep(storage(), readerId, recordId), progress, tier !== 'still'));
  const [opened] = useState(progress);
  const [landed, setLanded] = useState(from === null);
  useEffect(() => writeSeenStep(storage(), readerId, recordId, progress), [readerId, recordId, progress]);
  useEffect(() => {
    if (landed) return;
    const timer = window.setTimeout(() => setLanded(true), pictures.settled ? HOP_AFTER_MS : HOP_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [landed, pictures.settled]);
  const at = landed || from === null ? progress : from;
  const arriving = progress !== opened || (from !== null && landed);

  // Start with the reader's step in view.
  const measured = view !== null;
  useLayoutEffect(() => {
    const row = here.current?.getBoundingClientRect();
    // Not scrollIntoView: it would also scroll the world's box sideways on a narrow phone, where the track is wider than it.
    if (measured && row) window.scrollTo({ top: window.scrollY + row.top + row.height / 2 - window.innerHeight / 2, behavior: 'instant' });
  }, [measured]);

  const shown = view && { scene, steps, tier, view, pictures, scroller, zoomed: false };
  const layout = layoutOf(scene, steps);
  const { height, start, end } = layout;
  const up = scene.direction === 'up';
  // Not a household's own label: only the theme's names what's drawn there.
  const ownFirst = strings.journeys[scene.theme].stages[0];
  const finishRow = (
    <li className={end ? 'paper-journey__label paper-journey__label--end' : 'visually-hidden'} style={end ? { top: end.y, marginLeft: end.x } : undefined}>
      <span aria-hidden="true">{up ? '🏁' : '🐚'}</span> {up ? t.finishUp : t.finishDown}
    </li>
  );
  const startRow = (
    <li ref={progress === 0 ? here : undefined} className="paper-journey__label paper-journey__label--end" style={{ top: start.y, marginLeft: start.x }}>
      {progress === 0 && <span className="visually-hidden">{t.youAreHere}</span>} {t.start}
    </li>
  );
  return (
    <div className={`paper-journey${pictures.settled ? ' paper-page--ready' : ''}${tier === 'still' ? ' paper-page--still' : ''}${tier === 'full' || tier === 'no-close' ? ' paper-page--ambient' : ''}`} style={sceneStyle(scene)} data-motion={tier}>
      <div ref={back} className="paper-journey__back">
        {shown && <PaperBackdrop {...shown} step={progress} />}
      </div>
      <div className="paper-journey__world" style={{ minHeight: height }}>
        <div ref={world} className="paper-journey__scenery" style={{ height }}>
          <Track scene={scene} steps={steps} step={at} pictures={pictures} arriving={arriving} />
        </div>
        {shown && (
          <div className="paper-journey__passers">
            <PaperFront {...shown} kind="behind" />
          </div>
        )}
        <div ref={track} className="paper-journey__track" style={{ height }}>
          <ol className="paper-rows" reversed={up} aria-label={label}>
            {up ? finishRow : startRow}
            {stepOrder(scene, steps).map((i) => {
              const { label: name, stage, cover, filled, current } = row(i);
              const coverAt = scene.cover(i, layout);
              return (
                <li
                  key={i}
                  ref={current ? here : undefined}
                  className={`paper-row paper-step${filled ? ' paper-step--read' : ''}`}
                  style={rowPlace(scene, i, steps)}
                  aria-label={name}
                  aria-current={current ? 'step' : undefined}
                >
                  <StepNumber scene={scene} step={i} read={filled} pictures={pictures} />
                  {stage && (
                    <span className="paper-journey__label" style={beside(near(scene.tag(i, layout, stage === ownFirst), stage))}>
                      {stage}
                    </span>
                  )}
                  {cover && (
                    <span className="journey-step__cover paper-row__cover" style={{ ...beside(coverAt), transform: `rotate(${coverAt.side * 3}deg)` }} aria-hidden="true">
                      {cover}
                    </span>
                  )}
                </li>
              );
            })}
            {up ? startRow : finishRow}
          </ol>
          <Traveller scene={scene} steps={steps} step={at} tier={tier} pictures={pictures} badge={avatar} />
        </div>
        {shown && (
          <div className="paper-journey__close">
            <PaperFront {...shown} kind="close" />
          </div>
        )}
        <div className="paper-dim paper-journey__dim" aria-hidden="true" />
      </div>
      {/* Over the world's top: the same sky, up behind the title block. */}
      {scene.above && <div className="paper-journey__above" aria-hidden="true" />}
    </div>
  );
}
