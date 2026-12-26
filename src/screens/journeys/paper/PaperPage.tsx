import { use, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FINISH_SETTLE_MS, FINISH_START, finishStep, finishTimes, isMoving, type FinishEvent, type MovingPhase } from '../../../journeys/finale';
import { addFrame, RUNS_KEPT, startPart, type MoveRun, type PartFrames } from '../../../journeys/paperMoves';
import { LENGTHS, lowerTier, scrollForStep, tierNow, type PaperLength, type Tier, type TierChoice } from '../../../journeys/paperScene';
import type { JourneyId } from '../../../journeys/journeys';
import { href } from '../../../router';
import { fmt, strings } from '../../../strings';
import { Segmented } from '../../../ui/Segmented';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { useJourneySlow } from '../sceneMotionDev';
import PaperFinale from './PaperFinale';
import { loadPaper } from './loadPaper';
import { PaperBackdrop, PaperFront, PaperWorld, type View } from './PaperScenery';
import { sceneStyle } from './paperStyle';
import { pictureNames, pictureTotals, usePictures } from './pictures';
import { usePaperFrames } from './usePaperFrames';
import './paper.css';

/**
 * #/dev/redwood and the other paper journeys' pages (paperThemes.ts): one journey in cut paper (docs/journeys.md, "Paper art") at any motion level, with its
 * frame times, and its zoomed-out view. "Play finish" times each part of its finish (PaperFinale.tsx), as
 * the celebration plays it. Behind the developer tools' gate. Pretend books
 * only: it reads no reader's data and saves nothing but the page's own choices, for this tab.
 */

interface Choices {
  length: PaperLength;
  tier: TierChoice;
}

const CHOICES_KEY = 'library-card:dev-paper';
const TIER_CHOICES = ['auto', 'full', 'no-close', 'no-ambient', 'still'] as const satisfies readonly TierChoice[];
const t = strings.dev;
const TIER_NAMES: Record<TierChoice, string> = {
  auto: t.paperTierAuto,
  full: t.paperTierFull,
  'no-close': t.paperTierNoClose,
  'no-ambient': t.paperTierNoAmbient,
  still: t.paperTierStill,
};

function readChoices(): Choices {
  const fallback: Choices = { length: 15, tier: 'auto' };
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(CHOICES_KEY) ?? 'null') as Partial<Choices> | null;
    return {
      length: LENGTHS.find((n) => n === saved?.length) ?? fallback.length,
      tier: TIER_CHOICES.find((c) => c === saved?.tier) ?? fallback.tier,
    };
  } catch {
    return fallback;
  }
}

/** A finish being played, or shown as it ended, in the view it was started in. */
interface Playing {
  id: number;
  tier: Tier;
  auto: boolean;
  view: View;
  over: boolean;
}

/** A pretend reader, with the traveller. */
const BADGE = '🦊';
const PARTS = ['pan', 'payoff', 'zoom', 'stars'] as const satisfies readonly MovingPhase[];

interface FinishRunProps {
  theme: JourneyId;
  steps: number;
  /** The level it starts at, and whether slow frames lower it (Auto). */
  tier: Tier;
  auto: boolean;
  view: View;
  /** It's over: each part's frames, or none when the page was hidden part-way. */
  onDone: (parts: Omit<MoveRun, 'id'>[]) => void;
}

/** The finish once through, as the celebration plays it, with each part's frames counted. */
function FinishRun({ theme, steps, tier, auto, view, onDone }: FinishRunProps) {
  const [{ phase }, setState] = useState(FINISH_START);
  const send = useCallback((event: FinishEvent) => setState((s) => finishStep(s, event, { moves: tier !== 'still', canSkip: true })), [tier]);
  const parts = useRef(new Map<MovingPhase, PartFrames>());
  const heard = useRef(onDone);
  useEffect(() => {
    heard.current = onDone;
  });
  useEffect(() => {
    if (!isMoving(phase)) return;
    const timer = window.setTimeout(() => send('end'), finishTimes(steps)[phase]);
    return () => window.clearTimeout(timer);
  }, [phase, steps, send]);
  const over = phase !== 'waiting' && !isMoving(phase);
  useEffect(() => {
    if (!over) return;
    const size = { steps, ...view };
    heard.current(
      PARTS.flatMap((part): Omit<MoveRun, 'id'>[] => {
        const f = parts.current.get(part);
        if (f) return [{ part, average: f.ms / f.frames, slowest: f.slowest, from: f.from, to: f.to, ...size }];
        return tier === 'still' ? [{ part, average: null, slowest: null, from: tier, to: tier, ...size }] : [];
      }),
    );
  }, [over, steps, view, tier]);
  // Hidden part-way: its times would mean nothing.
  useEffect(() => {
    const hide = () => {
      if (!document.hidden) return;
      parts.current.clear();
      send('skip');
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [send]);
  const onReady = useCallback(() => send('start'), [send]);
  const onSlow = useCallback(() => send('slow'), [send]);
  const onMissing = useCallback(() => send('art-timeout'), [send]);
  const onFrame = useCallback((part: MovingPhase, dt: number, now: Tier) => {
    parts.current.set(part, addFrame(parts.current.get(part) ?? startPart(now), dt, now));
  }, []);
  return (
    <PaperFinale
      theme={theme}
      steps={steps}
      avatar={BADGE}
      phase={phase}
      tier={tier}
      lowers={auto}
      paused={false}
      settle={phase === 'pan' ? FINISH_SETTLE_MS : 0}
      onReady={onReady}
      onSlow={onSlow}
      onMissing={onMissing}
      onFrame={onFrame}
    />
  );
}

export default function PaperPage({ theme }: { theme: JourneyId }) {
  const art = use(loadPaper(theme));
  const title = fmt(t.paperTitle, { journey: strings.journeys[theme].title });
  const [choices, setChoices] = useState(readChoices);
  const [step, setStep] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [wide, setWide] = useState(false);
  const [allowed, setAllowed] = useState<Tier>('full');
  const [average, setAverage] = useState<number | null>(null);
  const [view, setView] = useState<View | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const [bar, setBar] = useState(0);
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);

  const { length } = choices;
  const tier = tierNow(choices.tier, allowed, reduced);
  const pictures = usePictures(art, pictureNames(art, wide));

  // "Play finish": each run starts afresh from the chosen level, whatever the last one dropped to.
  const [runs, setRuns] = useState<MoveRun[]>([]);
  const [played, setPlayed] = useState<Playing | null>(null);
  const plays = useRef(0);
  // Turning the screen ends it.
  const playing = played?.view === view ? played : null;
  const play = () => {
    if (!view || (playing && !playing.over)) return;
    setOpen(false);
    setZoomed(false);
    setPlayed({ id: ++plays.current, tier: tierNow(choices.tier, 'full', reduced), auto: choices.tier === 'auto', view, over: false });
  };
  const onDone = (id: number, parts: Omit<MoveRun, 'id'>[]) => {
    setPlayed((p) => (p?.id === id ? { ...p, over: true } : p));
    setRuns((before) => [...parts.map((part) => ({ id, ...part })).reverse(), ...before.filter((run) => run.id !== id)].slice(0, RUNS_KEPT));
  };

  const choose = (next: Partial<Choices>) => {
    setPlayed(null);
    const all = { ...choices, ...next };
    setChoices(all);
    try {
      window.sessionStorage.setItem(CHOICES_KEY, JSON.stringify(all));
    } catch {
      // Kept for this page only.
    }
  };

  useLayoutEffect(() => {
    const box = scroller.current;
    const top = barRef.current;
    if (!box || !top) return;
    const measure = () => {
      setView((v) => (v?.width === box.clientWidth && v.height === box.clientHeight ? v : { width: box.clientWidth, height: box.clientHeight }));
      setBar(top.offsetHeight);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    watch.observe(top);
    return () => watch.disconnect();
  }, []);

  // The page follows the traveller: a glide after a hop, at once after anything else (another length,
  // the screen turned). Zoomed out nothing scrolls on screen, so it's ready for zooming back in.
  const followed = useRef('');
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box || !view) return;
    const shown = `${length} ${view.width}`;
    const glide = followed.current === shown && !zoomed && tier !== 'still';
    followed.current = shown;
    const top = scrollForStep(art.scene, step, length, view.height);
    box.scrollTo({ top, behavior: glide ? 'smooth' : 'instant' });
    // Only when the traveller or the scene changes: not when a level or the zoom does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, length, view?.width]);

  // Auto never goes back up; choosing a level (or Auto again) starts afresh.
  const onFrames = useCallback((ms: number, slow: boolean) => {
    setAverage(ms);
    if (slow) setAllowed(lowerTier);
  }, []);
  const pretendSlow = useJourneySlow();
  usePaperFrames({ scroller, tier, settled: pictures.settled && !playing, always: true, pretendSlow, onFrames });

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const hop = () => {
    setPlayed(null);
    setStep((s) => (s >= length ? 0 : s + 1));
  };
  const zoom = () => {
    setPlayed(null);
    setWide(true);
    setZoomed((z) => !z);
  };
  const loadedTotals = pictureTotals(art, [...pictures.loaded], pictures.scale);
  const allTotals = pictureTotals(art, pictureNames(art, true), pictures.scale);
  const kb = (bytes: number) => Math.round(bytes / 1024);
  const mb = (bytes: number) => (bytes / 1048576).toFixed(1);
  const scene = view && !playing && { scene: art.scene, steps: length, tier, view, pictures, scroller };

  return (
    <main className={`paper-page${pictures.settled ? ' paper-page--ready' : ''}${tier === 'still' ? ' paper-page--still' : ''}${tier === 'full' || tier === 'no-close' ? ' paper-page--ambient' : ''}${playing && !playing.over ? ' paper-page--playing' : ''}`} style={sceneStyle(art.scene)}>
      <h1 className="visually-hidden">{title}</h1>
      {scene && <PaperBackdrop {...scene} step={step} zoomed={zoomed} />}
      <div ref={scroller} className={`paper-scroller${zoomed ? ' paper-scroller--held' : ''}`} role="region" aria-label={title} tabIndex={0}>
        {scene && <PaperWorld {...scene} step={step} zoomed={zoomed} bar={bar} />}
      </div>
      {scene && <PaperFront {...scene} zoomed={zoomed} />}
      {scene && <div className="paper-dim" aria-hidden="true" />}
      {playing && (
        <FinishRun
          key={playing.id}
          theme={theme}
          steps={length}
          tier={playing.tier}
          auto={playing.auto}
          view={playing.view}
          onDone={(parts) => onDone(playing.id, parts)}
        />
      )}

      <header ref={barRef} className="paper-bar">
        <a className="btn btn--small paper-bar__back" href={href('/dev')} aria-label={t.paperBack}>
          <span aria-hidden="true">←</span>
        </a>
        <button type="button" className="btn btn--small btn--primary" onClick={hop}>
          {step >= length ? t.paperAgain : t.paperHop}
        </button>
        <button type="button" className="btn btn--small" onClick={zoom} aria-pressed={zoomed}>
          {zoomed ? t.paperZoomIn : t.paperZoomOut}
        </button>
        <button type="button" className="btn btn--small" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="paper-options">
          {t.paperOptions}
        </button>
        <p className="visually-hidden" role="status">
          {fmt(t.paperStep, { step, steps: length })}
        </p>
        <div id="paper-options" className="paper-options" hidden={!open}>
          <Segmented
            label={t.paperLength}
            value={String(length)}
            onChange={(next) => {
              setStep(0);
              choose({ length: LENGTHS.find((n) => String(n) === next) ?? length });
            }}
            options={LENGTHS.map((n) => ({ value: String(n), label: fmt(t.paperBooks, { count: n }) }))}
          />
          <div className="chip-row" role="group" aria-label={t.paperMotion}>
            {TIER_CHOICES.map((c) => (
              <button
                key={c}
                type="button"
                className="btn btn--small paper-options__tier"
                aria-pressed={choices.tier === c}
                onClick={() => {
                  setAllowed('full');
                  choose({ tier: c });
                }}
              >
                {TIER_NAMES[c]}
              </button>
            ))}
          </div>
          <p className="small muted">
            {fmt(t.paperMotionNow, { tier: TIER_NAMES[tier], frame: average === null ? '–' : average.toFixed(1) })}
            {reduced && ` ${t.paperReduced}`}
          </p>
          <p className="small muted">
            {fmt(t.paperSizes, { kb: kb(loadedTotals.bytes), mb: mb(loadedTotals.decoded), allKb: kb(allTotals.bytes), allMb: mb(allTotals.decoded), scale: pictures.scale })}
            {pictures.missing > 0 && ` ${fmt(t.paperMissing, { count: pictures.missing })}`}
          </p>
        </div>
      </header>

      <section className="paper-tests" aria-label={t.paperRuns}>
        <ul className="paper-tests__runs small" role="status">
          {runs.map((run) => {
            const said = { part: t.paperPart[run.part], count: run.steps, width: run.width, height: run.height, from: TIER_NAMES[run.from], to: TIER_NAMES[run.to] };
            return (
              <li key={`${run.id} ${run.part}`}>
                {run.average === null || run.slowest === null
                  ? fmt(t.paperRunStill, said)
                  : fmt(t.paperRun, { ...said, average: run.average.toFixed(1), slowest: run.slowest.toFixed(0) })}
              </li>
            );
          })}
        </ul>
        <div className="paper-tests__buttons">
          <button type="button" className="btn btn--small" onClick={play}>
            {t.paperPlayFinish}
          </button>
        </div>
      </section>
    </main>
  );
}
