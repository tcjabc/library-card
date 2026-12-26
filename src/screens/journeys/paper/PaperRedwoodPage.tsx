import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RUNS_KEPT, type MoveRun } from '../../../journeys/paperMoves';
import { LENGTHS, lowerTier, scrollForStep, tierNow, type PaperLength, type Tier, type TierChoice } from '../../../journeys/paperScene';
import { href } from '../../../router';
import { fmt, strings } from '../../../strings';
import { Segmented } from '../../../ui/Segmented';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { useJourneySlow } from '../sceneMotionDev';
import { PaperMoves, type Move } from './PaperMoves';
import { PaperBackdrop, PaperFront, PaperWorld, type View } from './PaperRedwood';
import { pictureNames, pictureTotals, STAR_PICTURES, usePictures } from './pictures';
import { usePaperFrames } from './usePaperFrames';
import './paper.css';

/**
 * #/dev/redwood: the paper Redwood (docs/journeys.md, "Paper art") at any motion level, with its
 * frame times, and the zoomed-out view no journey screen has yet. "Play pan" and "Play zoom-out" time
 * the finish flow's moves, roughly (PaperMoves.tsx). Behind the developer tools' gate. Pretend books
 * only: it reads no reader's data and saves nothing but the page's own choices, for this tab.
 */

interface Choices {
  length: PaperLength;
  tier: TierChoice;
}

const CHOICES_KEY = 'library-card:dev-redwood';
const TIER_CHOICES = ['auto', 'full', 'no-close', 'no-ambient', 'still'] as const satisfies readonly TierChoice[];
const t = strings.dev;
const TIER_NAMES: Record<TierChoice, string> = {
  auto: t.redwoodTierAuto,
  full: t.redwoodTierFull,
  'no-close': t.redwoodTierNoClose,
  'no-ambient': t.redwoodTierNoAmbient,
  still: t.redwoodTierStill,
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

/** A move being played, or shown as it ended, in the view it was started in. */
interface Playing {
  id: number;
  move: Move;
  tier: Tier;
  auto: boolean;
  view: View;
  over: boolean;
}

export default function PaperRedwoodPage() {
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
  const [stars, setStars] = useState(false);
  const wanted = [...pictureNames(wide), ...(stars ? STAR_PICTURES : [])];
  const pictures = usePictures(wanted);

  // "Play pan" and "Play zoom-out": each run starts afresh from the chosen level, whatever the last one dropped to.
  const [runs, setRuns] = useState<MoveRun[]>([]);
  const [played, setPlayed] = useState<Playing | null>(null);
  const plays = useRef(0);
  // Turning the screen ends it.
  const playing = played?.view === view ? played : null;
  const arrived = pictures.settled && pictures.loaded.size + pictures.missing >= wanted.length;
  const play = (move: Move) => {
    if (!view || (playing && !playing.over)) return;
    if (move === 'zoom') {
      setWide(true);
      setStars(true);
    }
    setOpen(false);
    setZoomed(false);
    setPlayed({ id: ++plays.current, move, tier: tierNow(choices.tier, 'full', reduced), auto: choices.tier === 'auto', view, over: false });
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
    const scene = `${length} ${view.width}`;
    const glide = followed.current === scene && !zoomed && tier !== 'still';
    followed.current = scene;
    const top = scrollForStep(step, length, view.height);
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
  const loadedTotals = pictureTotals([...pictures.loaded], pictures.scale);
  const allTotals = pictureTotals(pictureNames(true), pictures.scale);
  const kb = (bytes: number) => Math.round(bytes / 1024);
  const mb = (bytes: number) => (bytes / 1048576).toFixed(1);
  // The page's own scene stays until the move's pictures are there.
  const scene = view && !(playing && arrived) && { steps: length, tier, view, pictures, scroller };

  return (
    <main className={`paper-page${pictures.settled ? ' paper-page--ready' : ''}${tier === 'still' ? ' paper-page--still' : ''}${playing && !playing.over ? ' paper-page--playing' : ''}`}>
      <h1 className="visually-hidden">{t.redwoodTitle}</h1>
      {scene && <PaperBackdrop {...scene} step={step} zoomed={zoomed} />}
      <div ref={scroller} className={`paper-scroller${zoomed ? ' paper-scroller--held' : ''}`} role="region" aria-label={t.redwoodTitle} tabIndex={0}>
        {scene && <PaperWorld {...scene} step={step} zoomed={zoomed} bar={bar} />}
      </div>
      {scene && <PaperFront {...scene} zoomed={zoomed} />}
      {scene && <div className="paper-dim" aria-hidden="true" />}
      {playing && arrived && (
        <PaperMoves
          key={playing.id}
          move={playing.move}
          steps={length}
          tier={playing.tier}
          auto={playing.auto}
          view={playing.view}
          bar={bar}
          pictures={pictures}
          onDone={(parts) => onDone(playing.id, parts)}
        />
      )}

      <header ref={barRef} className="paper-bar">
        <a className="btn btn--small paper-bar__back" href={href('/dev')} aria-label={t.redwoodBack}>
          <span aria-hidden="true">←</span>
        </a>
        <button type="button" className="btn btn--small btn--primary" onClick={hop}>
          {step >= length ? t.redwoodAgain : t.redwoodHop}
        </button>
        <button type="button" className="btn btn--small" onClick={zoom} aria-pressed={zoomed}>
          {zoomed ? t.redwoodZoomIn : t.redwoodZoomOut}
        </button>
        <button type="button" className="btn btn--small" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="paper-options">
          {t.redwoodOptions}
        </button>
        <p className="visually-hidden" role="status">
          {fmt(t.redwoodStep, { step, steps: length })}
        </p>
        <div id="paper-options" className="paper-options" hidden={!open}>
          <Segmented
            label={t.redwoodLength}
            value={String(length)}
            onChange={(next) => {
              setStep(0);
              choose({ length: LENGTHS.find((n) => String(n) === next) ?? length });
            }}
            options={LENGTHS.map((n) => ({ value: String(n), label: fmt(t.redwoodBooks, { count: n }) }))}
          />
          <div className="chip-row" role="group" aria-label={t.redwoodMotion}>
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
            {fmt(t.redwoodMotionNow, { tier: TIER_NAMES[tier], frame: average === null ? '–' : average.toFixed(1) })}
            {reduced && ` ${t.redwoodReduced}`}
          </p>
          <p className="small muted">
            {fmt(t.redwoodSizes, { kb: kb(loadedTotals.bytes), mb: mb(loadedTotals.decoded), allKb: kb(allTotals.bytes), allMb: mb(allTotals.decoded), scale: pictures.scale })}
            {pictures.missing > 0 && ` ${fmt(t.redwoodMissing, { count: pictures.missing })}`}
          </p>
        </div>
      </header>

      <section className="paper-tests" aria-label={t.redwoodRuns}>
        <ul className="paper-tests__runs small" role="status">
          {runs.map((run) => {
            const said = { part: t.redwoodPart[run.part], count: run.steps, width: run.width, height: run.height, from: TIER_NAMES[run.from], to: TIER_NAMES[run.to] };
            return (
              <li key={`${run.id} ${run.part}`}>
                {run.average === null || run.slowest === null
                  ? fmt(t.redwoodRunStill, said)
                  : fmt(t.redwoodRun, { ...said, average: run.average.toFixed(1), slowest: run.slowest.toFixed(0) })}
              </li>
            );
          })}
        </ul>
        <div className="paper-tests__buttons">
          <button type="button" className="btn btn--small" onClick={() => play('pan')}>
            {t.redwoodPlayPan}
          </button>
          <button type="button" className="btn btn--small" onClick={() => play('zoom')}>
            {t.redwoodPlayZoom}
          </button>
        </div>
      </section>
    </main>
  );
}
