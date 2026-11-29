import { useId, useState } from 'react';
import { MAX_CUSTOM_JOURNEY_STEPS, MIN_CUSTOM_JOURNEY_STEPS } from '../data';
import { getJourney, JOURNEYS, type JourneyId } from '../journeys/journeys';
import { playFinalePreview } from '../screens/journeys/finalePreview';
import { strings } from '../strings';
import { finalePreviewJourney } from './finalePreview';

const t = strings.dev;

/**
 * Dev only: "Play finale" (1.27.0) plays a journey's finale and celebration over this page
 * (CelebrationHost, through finalePreview.ts), from a pretend finished journey: no data is read or
 * written, and "Next" only closes it (nothing is marked celebrated). Pick a journey and a length (3–30: its own plays the built-in).
 */
export function FinalePanel() {
  const ids = { journey: useId(), length: useId(), note: useId() };
  const [theme, setTheme] = useState<JourneyId>(JOURNEYS[0].id);
  const [steps, setSteps] = useState<number>(JOURNEYS[0].steps);
  const valid = Number.isInteger(steps) && steps >= MIN_CUSTOM_JOURNEY_STEPS && steps <= MAX_CUSTOM_JOURNEY_STEPS;

  const play = () => {
    const journey = finalePreviewJourney(theme, steps);
    if (journey) playFinalePreview(journey);
  };

  return (
    <section className="stack card">
      <h2>{t.finaleHeading}</h2>
      <p className="muted small">{t.finaleIntro}</p>
      <div className="row">
        <label htmlFor={ids.journey} className="small">
          {t.finaleJourney}
        </label>
        <select
          id={ids.journey}
          className="input"
          value={theme}
          onChange={(e) => {
            const next = getJourney(e.target.value);
            if (!next) return;
            setTheme(next.id);
            setSteps(next.steps);
          }}
        >
          {JOURNEYS.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
        <label htmlFor={ids.length} className="small">
          {t.finaleLength}
        </label>
        <input
          id={ids.length}
          className="input input--short"
          type="number"
          inputMode="numeric"
          min={MIN_CUSTOM_JOURNEY_STEPS}
          max={MAX_CUSTOM_JOURNEY_STEPS}
          value={Number.isFinite(steps) ? steps : ''}
          aria-describedby={ids.note}
          onChange={(e) => setSteps(e.target.valueAsNumber)}
        />
        <button type="button" className="btn" disabled={!valid} onClick={play}>
          {t.finalePlay}
        </button>
      </div>
      <p id={ids.note} className="small muted">
        {t.finaleLengthNote}
      </p>
    </section>
  );
}
