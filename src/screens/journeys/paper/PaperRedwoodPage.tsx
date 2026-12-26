import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LENGTHS, lowerTier, scrollForStep, tierNow, type PaperLength, type Tier, type TierChoice } from '../../../journeys/paperScene';
import { href } from '../../../router';
import { fmt, strings } from '../../../strings';
import { Segmented } from '../../../ui/Segmented';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { PaperBackdrop, PaperFront, PaperWorld, type View } from './PaperRedwood';
import { pictureNames, pictureTotals, usePictures } from './pictures';
import { TodayRedwood } from './TodayRedwood';
import './paper.css';

/**
 * #/dev/redwood — a proof of Redwood Tree in cut paper (docs/journeys.md, "Paper art"), behind the
 * developer tools' gate. Pretend books only: it reads no reader's data and saves nothing but the
 * page's own choices, for this tab.
 */

type Art = 'paper' | 'today';

interface Choices {
  length: PaperLength;
  art: Art;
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
  const fallback: Choices = { length: 15, art: 'paper', tier: 'auto' };
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(CHOICES_KEY) ?? 'null') as Partial<Choices> | null;
    return {
      length: LENGTHS.find((n) => n === saved?.length) ?? fallback.length,
      art: saved?.art === 'today' ? 'today' : fallback.art,
      tier: TIER_CHOICES.find((c) => c === saved?.tier) ?? fallback.tier,
    };
  } catch {
    return fallback;
  }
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

  const { length, art } = choices;
  const paper = art === 'paper';
  const tier = tierNow(choices.tier, allowed, reduced);
  const pictures = usePictures(paper, wide);

  const choose = (next: Partial<Choices>) => {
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

  // The page follows the traveller: a glide after a hop, at once after anything else (another length or
  // art, the screen turned). Zoomed out nothing scrolls on screen, so it's ready for zooming back in.
  const followed = useRef('');
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box || !view) return;
    const scene = `${length} ${art} ${view.width}`;
    const glide = followed.current === scene && !zoomed && tier !== 'still';
    followed.current = scene;
    const row = art === 'today' ? box.querySelector<HTMLElement>(`[data-step="${step}"]`) : null;
    const top = row ? row.offsetTop - view.height * 0.55 : scrollForStep(step, length, view.height);
    box.scrollTo({ top, behavior: glide ? 'smooth' : 'instant' });
    // Only when the traveller or the scene changes: not when a level or the zoom does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, length, art, view?.width]);

  // Auto never goes back up; choosing a level (or Auto again) starts afresh.
  const onFrames = useCallback((ms: number, slow: boolean) => {
    setAverage(ms);
    if (slow) setAllowed(lowerTier);
  }, []);

  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const hop = () => setStep((s) => (s >= length ? 0 : s + 1));
  const zoom = () => {
    setWide(true);
    setZoomed((z) => !z);
  };
  const loadedTotals = pictureTotals([...pictures.loaded], pictures.scale);
  const allTotals = pictureTotals(pictureNames(true), pictures.scale);
  const kb = (bytes: number) => Math.round(bytes / 1024);
  const mb = (bytes: number) => (bytes / 1048576).toFixed(1);
  const scene = view && { steps: length, tier, view, pictures, scroller };

  return (
    <main className={`paper-page${pictures.settled ? ' paper-page--ready' : ''}${tier === 'still' ? ' paper-page--still' : ''}`}>
      <h1 className="visually-hidden">{t.redwoodTitle}</h1>
      {paper && scene && <PaperBackdrop {...scene} step={step} zoomed={zoomed} />}
      <div ref={scroller} className={`paper-scroller${zoomed && paper ? ' paper-scroller--held' : ''}`} role="region" aria-label={t.redwoodTitle} tabIndex={0}>
        {paper && scene && <PaperWorld {...scene} step={step} zoomed={zoomed} bar={bar} />}
        {!paper && <TodayRedwood steps={length} step={step} loops={tier === 'full' || tier === 'no-close'} still={tier === 'still'} scroller={scroller} />}
      </div>
      {paper && scene && <PaperFront {...scene} zoomed={zoomed} onFrames={onFrames} />}
      {paper && <div className="paper-dim" aria-hidden="true" />}

      <header ref={barRef} className="paper-bar">
        <a className="btn btn--small paper-bar__back" href={href('/dev')} aria-label={t.redwoodBack}>
          <span aria-hidden="true">←</span>
        </a>
        <button type="button" className="btn btn--small btn--primary" onClick={hop}>
          {step >= length ? t.redwoodAgain : t.redwoodHop}
        </button>
        <button type="button" className="btn btn--small" onClick={zoom} disabled={!paper} aria-pressed={zoomed && paper}>
          {zoomed && paper ? t.redwoodZoomIn : t.redwoodZoomOut}
        </button>
        <button type="button" className="btn btn--small" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="paper-options">
          {t.redwoodOptions}
        </button>
        <p className="visually-hidden" role="status">
          {fmt(t.redwoodStep, { step, steps: length })}
        </p>
        <div id="paper-options" className="paper-options" hidden={!open}>
          <Segmented
            label={t.redwoodArt}
            value={art}
            onChange={(next) => {
              setZoomed(false);
              choose({ art: next });
            }}
            options={[
              { value: 'paper', label: t.redwoodArtPaper },
              { value: 'today', label: t.redwoodArtToday },
            ]}
          />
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
          {paper && (
            <p className="small muted">
              {fmt(t.redwoodSizes, { kb: kb(loadedTotals.bytes), mb: mb(loadedTotals.decoded), allKb: kb(allTotals.bytes), allMb: mb(allTotals.decoded), scale: pictures.scale })}
              {pictures.missing > 0 && ` ${fmt(t.redwoodMissing, { count: pictures.missing })}`}
            </p>
          )}
        </div>
      </header>
    </main>
  );
}
