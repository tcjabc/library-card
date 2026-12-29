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
import { useCompletionCheck, useJourneyStatus, useWaitingHops } from './journeys/useJourneyStatus';
import { useHomeScene } from './useHomeScene';
import './hub.css';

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
  const hops = useWaitingHops(reader.id, status);
  const waiting = hops > 0 ? fmt(hops === 1 ? t.journeyHopsOne : t.journeyHops, { count: hops }) : null;
  const progress = status ? (waiting ?? fmt(t.journeyProgress, { progress: status.progress, steps: status.journey.steps })) : t.journeyPick;
  useCompletionCheck(store, reader.id);

  const notMe = () => {
    // Anything a grown-up left open on this device ends here too.
    signOutGrownUpReader();
    navigate('/');
  };

  const scene = useHomeScene();
  const theme = status?.journey.theme ?? null;

  return (
    <main className="page page--kid hub" data-journey={theme ?? undefined}>
      {scene && !journeyLoading && <scene.HomeScene theme={theme} steps={status?.journey.steps ?? 0} step={status?.progress ?? 0} avatar={reader.avatar} />}
      <div className="hub__dim" aria-hidden="true" />
      <div className="hub__column">
        <header className="hub__header paper-tag paper-tag--greeting">
          <span className="hub__face" aria-hidden="true">
            {reader.avatar}
          </span>
          <h1 className="hub__greeting">{fmt(t.greeting, { name: reader.display_name })}</h1>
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
                ? fmt(waiting ? t.journeyLabelHops : t.journeyLabel, { journey: status.journey.title, progress: status.progress, steps: status.journey.steps, hops: waiting ?? '' })
                : undefined
            }
          >
            {theme && <span className="hub__hero-tap" aria-hidden="true" />}
            <span className="hub__tag paper-tag paper-tag--large">
              <span className="hub__words">
                <span className="hub__label">{t.journey}</span>
                {(finish || !journeyLoading) && <span className="hub__detail">{finish ? t.journeyFinish : progress}</span>}
              </span>
              <PaperIcon name="next" className="hub__go" />
            </span>
          </a>
          <a className="hub__place hub__shelf" href={href('/shelf')}>
            <span className="hub__picture" />
            <span className="hub__tag paper-tag">
              <span className="hub__label">{t.shelf}</span>
            </span>
          </a>
          <a
            className="hub__place hub__library"
            href={href('/library')}
            aria-label={dueCount > 0 ? fmt(dueCount === 1 ? t.libraryDueOne : t.libraryDue, { count: dueCount }) : undefined}
          >
            <span className="hub__picture" />
            <span className="hub__tag paper-tag">
              <span className="hub__label">{t.library}</span>
            </span>
            {dueCount > 0 && (
              <span className="hub__badge paper-disc paper-disc--due" aria-hidden="true">
                {dueCount}
              </span>
            )}
          </a>
          <a className="hub__place hub__stack" href={href('/staircase')}>
            <span className="hub__picture" />
            <span className="hub__tag paper-tag paper-tag--large">
              <span className="hub__label">{t.staircase}</span>
              {familyReads !== undefined && (
                <span className="hub__detail">{fmt(familyReads === 1 ? t.familyReadsOne : t.familyReads, { count: familyReads.toLocaleString() })}</span>
              )}
            </span>
          </a>
        </nav>
        <button type="button" className="hub__not-me paper-tag" onClick={notMe} aria-label={t.notMeLabel}>
          <PaperIcon name="card" />
          {t.notMe}
        </button>
        <GrownUpsLink className="hub__grown-ups paper-tag" icon />
      </div>
    </main>
  );
}
