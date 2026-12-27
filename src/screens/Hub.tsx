import { useCallback } from 'react';
import { useDataQuery, type DataStore, type Reader } from '../data';
import { startFinish } from '../journeys/finishRecord';
import { useDueFinishes } from '../journeys/useDueFinishes';
import { useToday } from '../lib/clock';
import { dueStatus, needsAttention } from '../library/due';
import { href, navigate } from '../router';
import { signOutGrownUpReader } from '../session/grownUpReader';
import { fmt, strings } from '../strings';
import { PaperIcon } from '../ui/Icon';
import { GrownUpsLink } from './GrownUpsLink';
import { useCompletionCheck, useJourneyStatus } from './journeys/useJourneyStatus';
import { HOME_THEME, useHomeScene } from './useHomeScene';
import './hub.css';

/** A journey's length, for its scene before one is picked. */
const HOME_STEPS = 15;

/** #/hub — a child's home screen. A grown-up's is Home in their own space (grownups/tabs/HomeTab.tsx; App sends them there). */
export function Hub({ reader }: { reader: Reader }) {
  const t = strings.hub;
  const countQuery = useCallback((s: DataStore) => s.countHouseholdReads(reader.household_id), [reader.household_id]);
  const { data: familyReads } = useDataQuery(countQuery, ['read_events']);
  const loansQuery = useCallback((s: DataStore) => s.listActiveLoans(reader.id), [reader.id]);
  const { data: loans } = useDataQuery(loansQuery, ['loans']);
  const today = useToday();
  const dueCount = (loans ?? []).filter((loan) => needsAttention(dueStatus(loan.due_date, today))).length;
  const { status, loading: journeyLoading, store } = useJourneyStatus(reader.id);
  // A finished journey put off with "Later": the tile opens its finish, whatever journey is going now.
  const finish = useDueFinishes(reader.id)[0];
  const progress = status ? fmt(t.journeyProgress, { progress: status.progress, steps: status.journey.steps }) : t.journeyPick;
  useCompletionCheck(store, reader.id);

  const notMe = () => {
    // Anything a grown-up left open on this device ends here too.
    signOutGrownUpReader();
    navigate('/');
  };

  // Home is in the scene of the journey they're on (or the first one's, before they pick).
  const scene = useHomeScene(journeyLoading ? null : (status?.journey.theme ?? HOME_THEME));
  const steps = status?.journey.steps ?? HOME_STEPS;
  const step = status?.progress ?? 0;

  return (
    <main className="page page--kid hub">
      {scene && <scene.parts.HomeBackdrop art={scene.art} steps={steps} step={step} />}
      <header className="hub__header paper-card">
        <span className="hub__face" aria-hidden="true">
          {reader.avatar}
        </span>
        <h1 className="kid-title hub__greeting">{fmt(t.greeting, { name: reader.display_name })}</h1>
      </header>
      <nav className="hub__places" aria-label={t.navLabel}>
        <a
          className="hub__journey"
          href={href(status ? '/journey' : '/journeys')}
          onClick={(event) => {
            if (!finish) return;
            event.preventDefault();
            startFinish(finish.id);
          }}
          aria-label={
            status && !finish
              ? fmt(t.journeyLabel, { journey: status.journey.title, progress: status.progress, steps: status.journey.steps })
              : undefined
          }
        >
          {scene && status ? (
            <scene.parts.HomeTraveller art={scene.art} steps={steps} step={step} avatar={reader.avatar} />
          ) : (
            <span className="hub__traveller hub__traveller--none">{!journeyLoading && !status && <PaperIcon name="journey" />}</span>
          )}
          <span className="hub__tag paper-card">
            <span className="hub__label">{t.journey}</span>
            {(finish || !journeyLoading) && <span className="hub__detail">{finish ? t.journeyFinish : progress}</span>}
          </span>
        </a>
        <a className="hub__place paper-card" href={href('/shelf')}>
          <PaperIcon name="books" />
          <span className="hub__label">{t.shelf}</span>
        </a>
        <a
          className="hub__place paper-card"
          href={href('/library')}
          aria-label={dueCount > 0 ? fmt(dueCount === 1 ? t.libraryDueOne : t.libraryDue, { count: dueCount }) : undefined}
        >
          <PaperIcon name="library" />
          <span className="hub__label">{t.library}</span>
          {dueCount > 0 && (
            <span className="hub__badge" aria-hidden="true">
              {dueCount}
            </span>
          )}
        </a>
        <a className="hub__place paper-card" href={href('/staircase')}>
          <PaperIcon name="stack" />
          <span className="hub__label">{t.staircase}</span>
          {familyReads !== undefined && (
            <span className="hub__detail">{fmt(familyReads === 1 ? t.familyReadsOne : t.familyReads, { count: familyReads.toLocaleString() })}</span>
          )}
        </a>
      </nav>

      <div className="hub__footer">
        <button type="button" className="btn hub__not-me" onClick={notMe}>
          {t.notMe}
        </button>
        <GrownUpsLink className="btn hub__grown-ups" />
      </div>
    </main>
  );
}
