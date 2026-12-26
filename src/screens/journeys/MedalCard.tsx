import type { RefObject } from 'react';
import type { ResolvedJourney } from '../../journeys/resolve';
import { fmt, strings } from '../../strings';
import { celebrationTitle } from './celebrationParts';

interface MedalCardProps {
  /** Undefined: the plain 🏆. */
  journey: ResolvedJourney | undefined;
  titleId: string;
  /** On a journey-colour card, over the scene. */
  card: boolean;
  onNext: () => void;
  ref: RefObject<HTMLButtonElement | null>;
}

/** A finished journey's medal: the title, "N books", and on to the next journey. */
export function MedalCard({ journey, titleId, card, onNext, ref }: MedalCardProps) {
  const t = strings.journey;
  return (
    <div className={`celebration__body${card ? ' celebration__body--card' : ''}`}>
      <span className="celebration__badge" aria-hidden="true">
        {journey?.emoji ?? '🏆'}
      </span>
      <h2 id={titleId} className="celebration__title">
        {celebrationTitle(journey)}
      </h2>
      {journey && <p className="kid-lead">{fmt(t.celebrateBody, { journey: journey.title, steps: journey.steps })}</p>}
      <button ref={ref} type="button" className="btn btn--big btn--accent" data-toast-clear="if-room" onClick={onNext}>
        {t.celebrateNext}
      </button>
    </div>
  );
}
