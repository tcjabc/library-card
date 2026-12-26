import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ResolvedJourney } from '../../../journeys/resolve';
import { readSeenStep, settleFrom, writeSeenStep } from '../../../journeys/journeySeen';
import { crownTop, groundY, lowerTier, sideOf, stepTop, visitTier, worldHeight, type Tier } from '../../../journeys/paperScene';
import { useStackDecor } from '../../../staircase/decorSetting';
import { strings } from '../../../strings';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { publishSceneMotion, useJourneySlow, type SceneStep } from '../sceneMotionDev';
import { PaperBackdrop, PaperFront, Squirrel, StepDisc, Tree, type View } from './PaperRedwood';
import { noTree, pictureNames, usePictures } from './pictures';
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

interface PaperJourneyProps {
  journey: ResolvedJourney;
  progress: number;
  readerId: string;
  /** The reader's journey record (its seen step is kept per record). */
  recordId: string;
  avatar: string;
  /** The track's name for screen readers. */
  label: string;
  row: (step: number) => StepRow;
  /** There's no tree to show (its pictures can't be had): the screen shows its plain track instead. */
  onFail: () => void;
}

/** The squirrel hops to a new step this long after the pictures are up… */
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

/** The page's own scroll, measured from the top of the tree. The tree's place is read when the page's size changes, never while scrolling. */
function usePageScroller(back: RefObject<HTMLElement | null>, tree: RefObject<HTMLElement | null>): { scroller: RefObject<Scroller>; view: View | null } {
  const [view, setView] = useState<View | null>(null);
  const treeTop = useRef(0);
  const scroller = useRef<Scroller>({
    get scrollTop() {
      return window.scrollY - treeTop.current;
    },
    addEventListener: (type, listener, options) => window.addEventListener(type, listener, options),
    removeEventListener: (type, listener) => window.removeEventListener(type, listener),
  });
  useLayoutEffect(() => {
    const backdrop = back.current;
    const page = tree.current?.closest('main');
    if (!backdrop || !page) return;
    const measure = () => {
      if (tree.current) treeTop.current = tree.current.getBoundingClientRect().top + window.scrollY;
      // The backdrop is as tall as the large viewport, so a phone's browser bar sliding away changes nothing.
      const { offsetWidth: width, offsetHeight: height } = backdrop;
      setView((v) => (v?.width === width && v.height === height ? v : { width, height }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(backdrop);
    watch.observe(page);
    return () => watch.disconnect();
  }, [back, tree]);
  return { scroller, view };
}

/**
 * Redwood Tree's journey screen in cut paper (docs/journeys.md, "Paper art"): the track is the tree,
 * one branch a book, scrolled by the page itself. Back to front: the sky and forest, the tree,
 * butterflies, the track (numbers, covers, stage labels, the squirrel with the reader's avatar),
 * close leaves, and dark mode's sheet. Its motion is at most what the Sky decoration setting allows;
 * slow frames lower it for this visit only.
 */
export default function PaperJourney({ journey, progress, readerId, recordId, avatar, label, row, onFail }: PaperJourneyProps) {
  const { theme, steps } = journey;
  const t = strings.journey;
  const back = useRef<HTMLDivElement>(null);
  const tree = useRef<HTMLDivElement>(null);
  const here = useRef<HTMLLIElement>(null);
  const { scroller, view } = usePageScroller(back, tree);
  const pictures = usePictures(pictureNames(false));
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

  const failed = noTree(pictures);
  useEffect(() => {
    if (failed) onFail();
  }, [failed, onFail]);

  // The settle, as a hop: once per step change since this reader last saw the screen (the seen step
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
    // Not scrollIntoView: it would also scroll the tree's box sideways on a narrow phone, where the track is wider than it.
    if (measured && row) window.scrollTo({ top: window.scrollY + row.top + row.height / 2 - window.innerHeight / 2, behavior: 'instant' });
  }, [measured]);

  const scene = view && { steps, tier, view, pictures, scroller, zoomed: false };
  const height = worldHeight(steps);
  return (
    <div className={`paper-journey${pictures.settled ? ' paper-page--ready' : ''}${tier === 'still' ? ' paper-page--still' : ''}`} data-motion={tier}>
      <div ref={back} className="paper-journey__back">
        {scene && <PaperBackdrop {...scene} step={progress} />}
      </div>
      <div className="paper-journey__world" style={{ minHeight: height }}>
        <div ref={tree} className="paper-journey__tree" style={{ height }}>
          <Tree steps={steps} step={at} pictures={pictures} arriving={arriving} />
        </div>
        {scene && (
          <div className="paper-journey__butterflies">
            <PaperFront {...scene} kind="butterflies" />
          </div>
        )}
        <div className="paper-journey__track" style={{ height }}>
          <ol className="paper-rows" reversed aria-label={label}>
            <li className="paper-tag paper-tag--end" style={{ top: crownTop(steps) + 200 }}>
              <span aria-hidden="true">🏁</span> {t.finishUp}
            </li>
            {Array.from({ length: steps }, (_, i) => steps - i).map((i) => {
              const { label: name, stage, cover, filled, current } = row(i);
              return (
                <li
                  key={i}
                  ref={current ? here : undefined}
                  className={`paper-row paper-row--${sideOf(i) > 0 ? 'right' : 'left'} paper-step${filled ? ' paper-step--read' : ''}`}
                  style={{ top: stepTop(i, steps) }}
                  aria-label={name}
                  aria-current={current ? 'step' : undefined}
                >
                  <StepDisc step={i} read={filled} pictures={pictures} />
                  {stage && <span className="paper-tag">{stage}</span>}
                  {cover && (
                    <span className="journey-step__cover paper-row__cover" aria-hidden="true">
                      {cover}
                    </span>
                  )}
                </li>
              );
            })}
            <li ref={progress === 0 ? here : undefined} className="paper-tag paper-tag--end" style={{ top: groundY(steps) + 26 }}>
              {progress === 0 && <span className="visually-hidden">{t.youAreHere}</span>} {t.start}
            </li>
          </ol>
          <Squirrel steps={steps} step={at} tier={tier} picture={pictures.background('squirrel')} badge={avatar} />
        </div>
        {scene && (
          <div className="paper-journey__close">
            <PaperFront {...scene} kind="close" />
          </div>
        )}
        <div className="paper-dim paper-journey__dim" aria-hidden="true" />
      </div>
    </div>
  );
}
