import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useDataQuery, type Book, type DataStore, type Reader } from '../../data';
import { journeyOnScreen } from '../../journeys/finishRecord';
import { stageAt } from '../../journeys/journeys';
import { deviceStorage, readSeenStep } from '../../journeys/journeySeen';
import { hoppedStep } from '../../journeys/savedHops';
import { isPaper, sceneForJourney } from '../../journeys/scene';
import { booksToGo } from '../../journeys/progress';
import { href, navigate } from '../../router';
import { fmt, strings } from '../../strings';
import { BookCover } from '../../ui/BookCover';
import { BackFab } from '../BackFab';
import { ArtFailed } from './ArtFailed';
import { JourneyScene } from './JourneyScene';
import { journeyStyle } from './journeyStyle';
import { useCompletionCheck, useJourneyStatus } from './useJourneyStatus';
import './journeys.css';

/** The journeys in cut paper: a chunk of its own, and each one's art another (its pictures come later still, when it's on screen). */
const PaperJourney = lazy(() => import('./paper/PaperJourney'));

const IF_SLOW_MS = 500;

/**
 * #/journey — the active journey as a vertical track: the finish at the top
 * (at the bottom for journeys that go down), numbered steps, stage labels,
 * covers of the books that filled each step and the reader's avatar on the
 * step they've reached. No active journey: go to the gallery. Journeys with a
 * scene (journeys/scene.ts) show it behind the track, in depth layers that slide
 * as the reader moves along it. The ones in cut paper are drawn by paper/PaperJourney.tsx instead,
 * and fall back to the plain tinted track when their art can't be had.
 */
export function JourneyScreen({ reader }: { reader: Reader }) {
  const t = strings.journey;
  const { status, loading, store } = useJourneyStatus(reader.id);
  useCompletionCheck(store, reader.id);

  // Each book once (a re-read puts the same cover on several steps).
  const isbns = [...new Set((status?.filled ?? []).map((f) => f.isbn))].join('|');
  const booksQuery = useCallback(
    (s: DataStore) => (isbns ? s.getBooks(isbns.split('|')) : Promise.resolve([] as Book[])),
    [isbns],
  );
  const { data: books } = useDataQuery(booksQuery, ['books', 'covers']);
  const bookByIsbn = new Map((books ?? []).map((b) => [b.isbn, b]));

  // Finished while it's open: its finish starts at once, with no question first (CelebrationHost). So it
  // stays "on screen" through the redirect below, and stops being so when the screen closes any other way.
  const recordId = status?.record.id;
  const finished = useRef(false);
  useEffect(() => {
    if (recordId) journeyOnScreen(recordId);
  }, [recordId]);
  useEffect(
    () => () => {
      if (!finished.current) journeyOnScreen(null);
    },
    [],
  );

  const noJourney = !loading && store !== null && status === null;
  useEffect(() => {
    if (!noJourney) return;
    finished.current = true;
    navigate('/journeys', { replace: true });
  }, [noJourney]);

  // The paper art can't be had (offline, never kept here): the plain track, until the screen opens again.
  const [paperFailed, setPaperFailed] = useState(false);
  const onPaperFailed = useCallback(() => setPaperFailed(true), []);

  // Start with the avatar in view (long journeys are taller than the screen).
  const here = useRef<HTMLLIElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!status || scrolledFor.current === status.record.id || !here.current) return;
    scrolledFor.current = status.record.id;
    here.current.scrollIntoView({ block: 'center', behavior: 'instant' });
  });

  if (!status)
    return (
      <>
        <BackFab />
        <main className="page page--kid" aria-busy="true" />
      </>
    );

  const { journey, progress } = status;
  const down = journey.direction === 'down';
  const toGo = booksToGo(progress, journey.steps);
  const fillByStep = new Map(status.filled.map((f) => [f.step, f]));
  const steps = Array.from({ length: journey.steps }, (_, i) => i + 1);
  const ordered = down ? steps : [...steps].reverse();
  const scene = sceneForJourney(journey) !== null;
  const paper = isPaper(journey) && !paperFailed;

  /** What a step's row says and shows, on either track. */
  const row = (step: number, hopped: number) => {
    // A book whose hop is still waiting (journeys/savedHops.ts): its step isn't done yet.
    const fill = step <= hopped ? fillByStep.get(step) : undefined;
    const book = fill ? bookByIsbn.get(fill.isbn) : undefined;
    const title = book?.title ?? strings.shelf.thisBook;
    return {
      label: fill ? fmt(t.stepFilled, { step, title }) : fmt(t.step, { step }),
      stage: stageAt(journey, step),
      cover: fill ? <BookCover title={title} coverUrl={book?.cover_url ?? null} /> : null,
      filled: fill !== undefined,
      current: step === hopped,
    };
  };
  const trackLabel = fmt(t.trackLabel, { journey: journey.title, progress, steps: journey.steps });

  const finish = (
    <li className="journey-track__end journey-track__end--finish">
      <span className="journey-track__end-emoji" aria-hidden="true">
        {down ? '🐚' : '🏁'}
      </span>
      <span>{down ? t.finishDown : t.finishUp}</span>
    </li>
  );
  const startRow = (at: number) => (
    <li ref={at === 0 ? here : undefined} className="journey-track__end">
      {at === 0 && <Avatar reader={reader} />}
      <span>{t.start}</span>
    </li>
  );

  /** Without the paper art there are no hops: it's the reader's progress. While that's loading, the last hopped step. */
  const plainTrack = (at: number) => (
    <ol
      ref={track}
      className={`journey-track${down ? ' journey-track--down' : ''}`}
      aria-label={trackLabel}
    >
      {down ? startRow(at) : finish}
      {ordered.map((step) => {
        const { label, stage, cover, filled, current } = row(step, at);
        return (
          <li
            key={step}
            ref={current ? here : undefined}
            className={`journey-step${filled ? ' journey-step--filled' : ''}${current ? ' journey-step--current' : ''}`}
            aria-label={label}
            aria-current={current ? 'step' : undefined}
          >
            <span className="journey-step__stage">{stage}</span>
            <span className="journey-step__dot" aria-hidden="true">
              {current ? <Avatar reader={reader} /> : step}
            </span>
            <span className="journey-step__cover" aria-hidden="true">
              {cover}
            </span>
          </li>
        );
      })}
      {down ? finish : startRow(at)}
    </ol>
  );

  return (
    <>
      {/* Back stays in the corner however far the track scrolls (outside <main>: the scene's rules
          for main's children would otherwise reach it). */}
      <BackFab />
      <main className={`page page--kid journey-page${scene ? ' journey-page--scene' : ''}${paper ? ' journey-page--paper' : ''}`} style={journeyStyle(journey)}>
        {scene && <JourneyScene journey={journey} progress={progress} readerId={reader.id} recordId={status.record.id} trackRef={track} />}
        {/* The side column in the landscape band (docs/journeys.md, "The screen"); elsewhere display:
            contents, so Change journey is a row level with Back and the title block is under it. */}
        <div className="journey-page__side">
          <div className="row journey-page__nav">
            <a className="link-quiet journey-page__change" href={href('/journeys')}>
              {t.change}
            </a>
          </div>
          <header className="center-stack journey-page__head">
            <h1 className="kid-title">
              <span aria-hidden="true">{journey.emoji}</span> {journey.title}
            </h1>
            <p className="journey-page__to-go">{toGo === 1 ? t.toGoOne : fmt(t.toGo, { count: toGo })}</p>
          </header>
        </div>

        {paper ? (
          <ArtFailed where="journey" onFail={onPaperFailed}>
            <Suspense fallback={<IfSlow>{plainTrack(hoppedStep(readSeenStep(deviceStorage(), reader.id, status.record.id), progress))}</IfSlow>}>
              <PaperJourney
                key={status.record.id}
                journey={journey}
                progress={progress}
                readerId={reader.id}
                recordId={status.record.id}
                avatar={reader.avatar}
                label={trackLabel}
                row={row}
                onFail={onPaperFailed}
              />
            </Suspense>
          </ArtFailed>
        ) : (
          plainTrack(progress)
        )}
      </main>
    </>
  );
}

function Avatar({ reader }: { reader: Reader }) {
  return (
    <span className="journey-avatar" title={strings.journey.youAreHere}>
      <span className="visually-hidden">{strings.journey.youAreHere}</span>
      <span aria-hidden="true">{reader.avatar}</span>
    </span>
  );
}

/** Shown only once the wait gets noticeable, so a quick load doesn't flash it. */
function IfSlow({ children }: { children: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), IF_SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return slow ? children : null;
}
