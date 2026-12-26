import { lazy, Suspense, useEffect, useRef } from 'react';
import { isPaper } from '../../journeys/paperThemes';
import type { ResolvedJourney } from '../../journeys/resolve';
import { lastHashChangeFromApp } from '../../router';
import { fmt, strings } from '../../strings';
import { Sheet } from '../../ui/Sheet';
import { finishLevel } from './celebrationParts';

/** Loads the finish's scene and pictures behind the question; if they can't be had, the finish deals with it. */
const FinishPictures = lazy(() => import('./paper/PaperFinale').then((m) => ({ default: m.FinishPictures })).catch(() => ({ default: () => null })));

interface FinishQuestionProps {
  /** The finished journey, or undefined when this device doesn't have it (yet). */
  journey: ResolvedJourney | undefined;
  onSee: () => void;
  /** "Later", ✕, Back, Escape or a tap outside. */
  onLater: () => void;
}

/** "You finished Redwood Tree!": see the finish now, or later (docs/journeys.md, "The finish"). */
export function FinishQuestion({ journey, onSee, onLater }: FinishQuestionProps) {
  const t = strings.journey;
  const inside = useRef<HTMLParagraphElement>(null);
  const later = useRef(onLater);
  useEffect(() => {
    later.current = onLater;
  });
  useEffect(() => {
    const onHash = () => {
      if (!lastHashChangeFromApp()) later.current();
    };
    // Newer Android Chrome's Back can close a modal dialog without a cancel event.
    const dialog = inside.current?.closest('dialog');
    const onClosed = () => {
      if (dialog?.isConnected && !dialog.open) later.current();
    };
    window.addEventListener('hashchange', onHash);
    dialog?.addEventListener('close', onClosed);
    return () => {
      window.removeEventListener('hashchange', onHash);
      dialog?.removeEventListener('close', onClosed);
    };
  }, []);

  return (
    <Sheet
      title={journey ? fmt(t.finishedTitle, { journey: journey.title }) : t.finishedTitleUnknown}
      onClose={onLater}
      footer={
        <div className="action-row">
          <button type="button" className="btn btn--big btn--primary" onClick={onSee}>
            {t.seeFinish}
          </button>
          <button type="button" className="btn btn--big" onClick={onLater}>
            {t.later}
          </button>
        </div>
      }
    >
      <p ref={inside} className="kid-lead">
        <span aria-hidden="true">{journey?.emoji ?? '🏆'}</span> {t.finishedBody}
      </p>
      {journey && isPaper(journey) && (
        <Suspense fallback={null}>
          <FinishPictures theme={journey.theme} tier={finishLevel()} />
        </Suspense>
      )}
    </Sheet>
  );
}
