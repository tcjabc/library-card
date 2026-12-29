import { PaperIcon } from '../../ui/Icon';
import { useCallback, useState } from 'react';
import { useDataQuery, type DataStore, type Reader, type ReaderJourney } from '../../data';
import { JOURNEYS, type Journey } from '../../journeys/journeys';
import { deviceStorage, writeSeenStep } from '../../journeys/journeySeen';
import { builtInThemeOf, completedByTheme, listedCustomJourneys, standardJourneyDefinition, startBuiltIn, type ResolvedJourney } from '../../journeys/resolve';
import { useCustomJourneys } from '../../journeys/useCustomJourneys';
import { startSteps } from '../../journeys/startFlow';
import { navigate } from '../../router';
import { fmt, strings } from '../../strings';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { BackToHub } from '../BackToHub';
import { journeyStyle } from './journeyStyle';
import { StartJourneySheet } from './StartJourneySheet';
import { useCompletionCheck, useJourneyStatus } from './useJourneyStatus';
import './journeys.css';

/**
 * #/journeys — pick a journey. A built-in one is 15 books unless a grown-up picks another length as
 * it starts; the household's own keep their length. Either way a child needs a grown-up there and then
 * (1.52.0, StartJourneySheet). A grown-up reader starts one of the household's own with a tap; if
 * another is going, confirm first. The old one stops and stays in the history as abandoned.
 * The household's own journeys (1.26.0) come first, under "Our journeys": the
 * archived ones are left out, except the one this reader is on.
 */
export function JourneyGallery({ reader }: { reader: Reader }) {
  const t = strings.journey;
  const toast = useToast();
  const { status, store } = useJourneyStatus(reader.id);
  useCompletionCheck(store, reader.id);
  const countsQuery = useCallback((s: DataStore) => s.countCompletedJourneys(reader.id), [reader.id]);
  const { data: completed } = useDataQuery(countsQuery, ['reader_journeys']);
  const [confirming, setConfirming] = useState<ResolvedJourney | null>(null);
  const customs = listedCustomJourneys(useCustomJourneys(), status?.journey.id);
  const finished = completedByTheme(completed ?? {});
  /** The built-in the reader is on, at whatever length. */
  const activeTheme = status && builtInThemeOf(status.journey.id);
  const [starting, setStarting] = useState<ResolvedJourney | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (begin: (s: DataStore) => Promise<ReaderJourney>) => {
    if (!store || busy) return;
    setBusy(true);
    try {
      const record = await begin(store);
      // Started here, so every book from now on is a hop to make here.
      writeSeenStep(deviceStorage(), reader.id, record.id, 0);
      navigate('/journey');
    } catch (error) {
      console.error('[journey] start failed', error);
      toast({ message: t.startError });
      setBusy(false);
    }
  };

  const start = (journey: ResolvedJourney) => run((s) => s.startJourney(reader.id, journey.id));

  const pick = (journey: ResolvedJourney) => {
    if (status?.journey.id === journey.id) navigate('/journey');
    else if (startSteps(reader, 'own').length > 0) setStarting(journey);
    else if (status) setConfirming(journey);
    else void start(journey);
  };

  const customCard = (journey: ResolvedJourney) => card(journey, status?.journey.id === journey.id, completed?.[journey.id] ?? 0, () => pick(journey));

  /** A built-in's card: the reader's own length while they're on it, else the usual 15. */
  const builtInCard = (journey: Journey) => {
    const active = activeTheme === journey.id;
    return card(active && status ? status.journey : standardJourneyDefinition(journey.id), active, finished[journey.id] ?? 0, () =>
      active ? navigate('/journey') : setStarting(journey),
    );
  };

  const card = (journey: ResolvedJourney, active: boolean, times: number, onPick: () => void) => {
    const label = [
      fmt(t.startLabel, { journey: journey.title, count: journey.steps }),
      active && status ? fmt(t.activeLabel, { progress: status.progress, steps: journey.steps }) : null,
      times === 1 ? t.completedLabelOne : times > 1 ? fmt(t.completedLabel, { count: times }) : null,
    ]
      .filter(Boolean)
      .join('. ');
    return (
      <li key={builtInThemeOf(journey.id) ?? journey.id}>
        <button
          type="button"
          className={`journey-card${journey.isCustom && !journey.isStandard ? ' journey-card--custom' : ''}${active ? ' journey-card--active' : ''}`}
          style={journeyStyle(journey)}
          aria-label={label}
          aria-current={active ? 'true' : undefined}
          disabled={busy}
          onClick={onPick}
        >
          {times > 0 && (
            <span className="journey-card__done" aria-hidden="true">
              {fmt(t.completed, { count: times })}
            </span>
          )}
          <span className="journey-card__emoji" aria-hidden="true">
            {journey.emoji}
          </span>
          <span className="journey-card__title">{journey.shortTitle ?? journey.title}</span>
          <span className="journey-card__detail" aria-hidden="true">
            {active && status
              ? fmt(t.active, { progress: status.progress, steps: journey.steps })
              : fmt(t.books, { count: journey.steps })}
          </span>
        </button>
      </li>
    );
  };

  return (
    <main className="page page--kid page--wall page--wide">
      <BackToHub />
      <header className="stack">
        <h1 className="kid-title">
          <PaperIcon name="journey" /> {t.galleryTitle}
        </h1>
        <p className="kid-lead">{t.galleryIntro}</p>
      </header>

      {customs.length > 0 && (
        <section className="stack" aria-labelledby="our-journeys">
          <h2 id="our-journeys" className="kid-heading">
            {t.ourJourneys}
          </h2>
          <ul className="journey-grid">{customs.map(customCard)}</ul>
          <h2 className="kid-heading">{t.moreJourneys}</h2>
        </section>
      )}
      <ul className="journey-grid">{JOURNEYS.map(builtInCard)}</ul>

      {starting && (
        <StartJourneySheet
          reader={reader}
          journey={starting}
          stops={status?.journey.title ?? null}
          busy={busy}
          onStart={(steps) => void (starting.isCustom ? start(starting) : run((s) => startBuiltIn(s, reader.id, starting.theme, steps)))}
          onClose={() => setStarting(null)}
        />
      )}

      {confirming && status && (
        <Sheet
          title={fmt(t.switchTitle, { journey: confirming.title })}
          onClose={() => setConfirming(null)}
          footer={
            <div className="action-row">
              <button
                type="button"
                className="btn btn--big btn--primary"
                disabled={busy}
                onClick={() => {
                  const next = confirming;
                  setConfirming(null);
                  void start(next);
                }}
              >
                {fmt(t.switchConfirm, { journey: confirming.title })}
              </button>
              <button type="button" className="btn btn--big" onClick={() => setConfirming(null)}>
                {fmt(t.switchCancel, { old: status.journey.title })}
              </button>
            </div>
          }
        >
          <p className="kid-lead">{fmt(t.switchBody, { old: status.journey.title })}</p>
        </Sheet>
      )}
    </main>
  );
}
