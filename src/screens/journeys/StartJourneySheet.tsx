import { useState } from 'react';
import { MAX_CUSTOM_JOURNEY_STEPS, MIN_CUSTOM_JOURNEY_STEPS, type Reader } from '../../data';
import { STANDARD_LENGTH, STANDARD_PRESETS, type ResolvedJourney } from '../../journeys/resolve';
import { startSteps, type StartStep } from '../../journeys/startFlow';
import { fmt, strings } from '../../strings';
import { LengthPicker } from '../../ui/LengthPicker';
import { Sheet } from '../../ui/Sheet';
import { GrownUpCheck } from '../GrownUpCheck';

const t = strings.journey;

interface StartJourneySheetProps {
  reader: Pick<Reader, 'kind'>;
  /** A built-in, or one of the household's own (isCustom): that one keeps its length. */
  journey: ResolvedJourney;
  /** The title of the journey this one stops, if one is going. */
  stops: string | null;
  busy: boolean;
  onStart: (steps: number) => void;
  /** "Later", ✕, Back or a tap outside: nothing is saved. */
  onClose: () => void;
}

/**
 * Starting a journey (1.52.0, startFlow.ts). A child asks and a grown-up passes the check (the
 * household PIN, or the gate). A built-in then shows its length (15 books, 3–30) to change and start;
 * one of the household's own starts at once, at its own length. A grown-up reader goes straight to a
 * built-in's length. Until it starts nothing is stored, so there is no waiting state to sync.
 */
export function StartJourneySheet({ reader, journey, stops, busy, onStart, onClose }: StartJourneySheetProps) {
  const flow = startSteps(reader, journey.isCustom ? 'own' : 'built-in');
  const [step, setStep] = useState<StartStep>(flow[0] ?? 'ask');
  const [steps, setSteps] = useState(STANDARD_LENGTH);
  const title = fmt(t.switchTitle, { journey: journey.title });
  const stopsNote = stops && <p className="kid-lead">{fmt(t.switchBody, { old: stops })}</p>;
  const later = (
    <button type="button" className="btn btn--big" onClick={onClose}>
      {t.later}
    </button>
  );

  if (step === 'check') {
    return (
      <Sheet key="check" title={title} onClose={onClose}>
        <GrownUpCheck pinReason={t.startPinReason} gateReason={t.startGateReason} onPass={() => (flow.includes('length') ? setStep('length') : onStart(journey.steps))} onCancel={() => setStep('ask')} />
      </Sheet>
    );
  }

  if (step === 'ask') {
    return (
      <Sheet
        key="ask"
        title={title}
        onClose={onClose}
        footer={
          <div className="action-row">
            <button type="button" className="btn btn--big btn--primary" onClick={() => setStep('check')}>
              {t.grownUpHere}
            </button>
            {later}
          </div>
        }
      >
        <p className="kid-lead">{t.askGrownUp}</p>
        {journey.isCustom && <p className="kid-lead">{fmt(t.books, { count: journey.steps })}</p>}
        {stopsNote}
      </Sheet>
    );
  }

  return (
    <Sheet
      key="length"
      title={title}
      onClose={onClose}
      footer={
        <div className="action-row">
          <button type="button" className="btn btn--big btn--primary" disabled={busy} onClick={() => onStart(steps)}>
            {fmt(t.startWith, { count: steps })}
          </button>
          {later}
        </div>
      }
    >
      {stopsNote}
      <LengthPicker
        label={t.lengthLabel}
        value={steps}
        min={MIN_CUSTOM_JOURNEY_STEPS}
        max={MAX_CUSTOM_JOURNEY_STEPS}
        presets={STANDARD_PRESETS}
        onChange={setSteps}
        help={t.lengthHelp}
      />
    </Sheet>
  );
}
