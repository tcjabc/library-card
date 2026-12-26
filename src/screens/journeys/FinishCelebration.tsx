import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type ComponentType } from 'react';
import { canFinish, FINISH_ART_WAIT_MS, FINISH_SETTLE_MS, FINISH_START, finishStep, finishTimes, isMoving, isStill, type FinishEvent } from '../../journeys/finale';
import { browserClock, phaseClock } from '../../journeys/phaseClock';
import type { ResolvedJourney } from '../../journeys/resolve';
import { lastHashChangeFromApp } from '../../router';
import { useActiveReader } from '../../session/activeReader';
import { strings } from '../../strings';
import { prefersReducedMotion } from '../../ui/confetti';
import { focusQuietly } from '../../ui/quietFocus';
import { useDocumentVisible } from '../../ui/useDocumentVisible';
import { ArtFailed } from './ArtFailed';
import { CelebrationDialog } from './CelebrationDialog';
import { celebrationTitle, finishLevel, useConfetti } from './celebrationParts';
import { journeyStyle } from './journeyStyle';
import { MedalCard } from './MedalCard';
import type { PaperFinaleProps } from './paper/PaperFinale';

/**
 * The paper finish's scene: its own lazy chunk. If it can't load (offline before it was cached, a chunk
 * gone after an update) the celebration goes on without it.
 */
const PaperFinale = lazy<ComponentType<PaperFinaleProps>>(() =>
  import('./paper/PaperFinale').catch((error: unknown) => {
    console.error('[celebration] finish', error);
    return { default: Unavailable };
  }),
);

function Unavailable({ onMissing }: PaperFinaleProps) {
  useEffect(() => onMissing(), [onMissing]);
  return null;
}

interface FinishCelebrationProps {
  /** The finished journey: one drawn in cut paper. */
  journey: ResolvedJourney;
  /** Its medal has shown on this device before: a tap, Enter or Space goes straight there. */
  canSkip: boolean;
  /** The medal is up: it has played. */
  onPlayed: () => void;
  /** Back or Escape before the medal: not seen, like "Later". */
  onLeave: () => void;
  /** The medal's button (or Escape there): celebrated. */
  onDone: () => void;
}

/**
 * A paper journey's finish (src/journeys/finale.ts, docs/journeys.md "The finish"): the pan, the
 * payoff, the zoom-out and "Well Done", then the medal card. This holds the phases and their time;
 * PaperFinale.tsx draws them. Hiding the app pauses it all, and it carries on when it's back.
 */
export function FinishCelebration({ journey, canSkip, onPlayed, onLeave, onDone }: FinishCelebrationProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const medal = useRef<HTMLButtonElement>(null);
  const { reader } = useActiveReader();
  const visible = useDocumentVisible();
  const [level] = useState(finishLevel);
  const [times] = useState(() => finishTimes(journey.steps));
  const [state, setState] = useState(FINISH_START);
  const { phase } = state;
  const send = useCallback((event: FinishEvent) => setState((s) => finishStep(s, event, { moves: level !== 'still', canSkip })), [level, canSkip]);

  // It starts once the pictures are there and the page is visible, whichever comes last.
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onSlow = useCallback(() => send('slow'), [send]);
  const onMissing = useCallback(() => send('art-timeout'), [send]);
  useEffect(() => {
    if (phase !== 'waiting' || !visible) return;
    if (ready) {
      const now = window.setTimeout(() => send('start'));
      return () => window.clearTimeout(now);
    }
    const timer = window.setTimeout(() => send('art-timeout'), FINISH_ART_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [phase, ready, visible, send]);

  // Each moving phase's time, held while the page is hidden.
  const clock = useRef<ReturnType<typeof phaseClock> | null>(null);
  useEffect(() => {
    if (!isMoving(phase)) return;
    const own = phaseClock(browserClock(), times[phase], () => send('end'));
    clock.current = own;
    return () => {
      own.pause();
      clock.current = null;
    };
  }, [phase, times, send]);
  useEffect(() => {
    if (visible) clock.current?.run();
    else clock.current?.pause();
  }, [visible, phase]);

  // Back (or Forward) leaves; the app's own redirect (the journey screen, as the journey completes) doesn't.
  const party = phase === 'party';
  const left = useRef(onLeave);
  const played = useRef(onPlayed);
  useEffect(() => {
    left.current = onLeave;
    played.current = onPlayed;
  });
  useEffect(() => {
    if (party) return;
    const onHash = () => {
      if (!lastHashChangeFromApp()) left.current();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [party]);

  // Focus: the dialog while it moves (Enter and Space reach it), else the button that's up. A button
  // does nothing in its first moment, so a tap meant for the picture before can't press it.
  const shownAt = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = performance.now();
    focusQuietly(party ? medal.current : isStill(phase) ? next.current : dialog.current);
    if (party) played.current();
  }, [phase, party]);
  const pressed = (act: () => void) => () => {
    if (canFinish(performance.now(), shownAt.current)) act();
  };
  const finish = pressed(onDone);
  useConfetti(party && visible && !prefersReducedMotion());

  const title = celebrationTitle(journey);
  return (
    <CelebrationDialog
      ref={dialog}
      labelledBy={titleId}
      style={journeyStyle(journey)}
      onCancel={() => (party ? finish() : onLeave())}
      onClick={() => send('skip')}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        send('skip');
      }}
    >
      {state.scene && (
        <div className={`journey-finale${phase === 'waiting' ? ' journey-finale--waiting' : ' journey-finale--shown'}`} aria-hidden="true">
          <ArtFailed where="celebration" onFail={onMissing}>
            <Suspense fallback={null}>
              <PaperFinale
                theme={journey.theme}
                steps={journey.steps}
                avatar={reader?.avatar}
                phase={phase}
                tier={level}
                lowers
                paused={!visible}
                settle={phase === 'pan' ? FINISH_SETTLE_MS : 0}
                onReady={onReady}
                onSlow={onSlow}
                onMissing={onMissing}
              />
            </Suspense>
          </ArtFailed>
        </div>
      )}
      {party ? (
        <MedalCard ref={medal} journey={journey} titleId={titleId} card={state.scene} onNext={finish} />
      ) : (
        // The title is there from the start, for screen readers; the card comes with the medal.
        <h2 id={titleId} className="visually-hidden">
          {title}
        </h2>
      )}
      {isStill(phase) && (
        <button
          key={phase}
          ref={next}
          type="button"
          className={`btn btn--big btn--accent celebration__next${journey.direction === 'down' ? ' celebration__next--high' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            pressed(() => send('next'))();
          }}
        >
          {strings.journey.finishNext}
        </button>
      )}
    </CelebrationDialog>
  );
}
