import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { earnedTrophies, ensureTrophyList, markTrophyCelebrated, useTrophyList } from '../../collections/trophies';
import { noteViewId, useDataQuery, type DataStore, type ParentNote, type Reader } from '../../data';
import { dueNote, firstReadMoments, journeyMoments } from '../../notes/due';
import { isGuarded, markShown, pruneGuard } from '../../notes/guard';
import { isGrownUpPath } from '../../grownups/session';
import { ensureCelebrationList, markCelebrated, useCelebrationList } from '../../journeys/celebration';
import { FINALE_ART_WAIT_MS, canFinish, finalePlan, finaleStep, initialFinale, type FinaleEvent } from '../../journeys/finale';
import { forgetFinish, hasPlayed, markPlayed, nextFinish, putOff, startFinish, stopFinish, useFinishRecord } from '../../journeys/finishRecord';
import { isPaper } from '../../journeys/paperThemes';
import { resolveWhenLoaded, type ResolvedJourney } from '../../journeys/resolve';
import { useCustomJourneyList } from '../../journeys/useCustomJourneys';
import { useDueFinishes } from '../../journeys/useDueFinishes';
import { lastHashChangeFromApp, navigate, useHashPath } from '../../router';
import { useActiveReader, useActiveReaderId } from '../../session/activeReader';
import { fmt, strings } from '../../strings';
import { readStackDecor } from '../../staircase/decorSetting';
import { prefersReducedMotion } from '../../ui/confetti';
import { focusQuietly } from '../../ui/quietFocus';
import { documentVisible, useDocumentVisible } from '../../ui/useDocumentVisible';
import { CelebrationDialog } from './CelebrationDialog';
import { celebrationTitle, useConfetti } from './celebrationParts';
import { endFinalePreview, useFinalePreview } from './finalePreview';
import { FinishCelebration } from './FinishCelebration';
import { FinishQuestion } from './FinishQuestion';
import { journeyStyle } from './journeyStyle';
import { MedalCard } from './MedalCard';
import './journeys.css';

/** A child's due note, with its author; and the notes they have seen (for the guard). */
async function loadDueNote(store: DataStore, readerId: string) {
  const reader = await store.getReader(readerId);
  if (!reader || reader.kind !== 'child') return null;
  const [notes, events, history] = await Promise.all([store.listNotesForReader(readerId), store.listReadEvents(readerId), store.listJourneyHistory(readerId)]);
  const recorded = notes.filter((n) => n.seen_at).map((n) => noteViewId(n.note.id, readerId));
  const due = dueNote(notes, { after_book: firstReadMoments(events), journey_done: journeyMoments(history) });
  const author = due?.note.author_id ? await store.getReader(due.note.author_id) : null;
  return { note: due?.note ?? null, author, recorded };
}

/**
 * Full-screen "You reached the top!" over whatever screen the reader is on, for a finished
 * journey this device hasn't celebrated yet (journeys/celebration.ts), however it was finished:
 * here, in another tab, or on another device through sync. Its medal's button marks it celebrated on
 * this device. Not shown in the grown-up area or on the sign-in screen.
 *
 * Finished on the journey screen it starts at once; anywhere else a question comes first, "See the
 * finish" or "Later" (journeys/finishRecord.ts). Put off, it waits for the hub's journey tile or the
 * next sign-in, and holds nothing else up.
 *
 * With no journey to show, a collection trophy ("Whole set read!") the reader holds and this
 * device hasn't celebrated (src/collections/trophies.ts) shows the same way, once. After those, a
 * child's due parent note (src/notes/due.ts), one at a time.
 */
export function CelebrationHost() {
  const readerId = useActiveReaderId();
  const { reader: active } = useActiveReader();
  const path = useHashPath();
  const { celebrated, paused } = useCelebrationList();
  const due = useDueFinishes(readerId);
  const record = useFinishRecord();

  const trophies = useTrophyList();
  const trophyQuery = useCallback((s: DataStore) => (readerId ? earnedTrophies(s, readerId) : Promise.resolve([])), [readerId]);
  const { data: earned, store } = useDataQuery(trophyQuery, ['collections', 'books', 'read_events', 'home_items']);

  // First run of this version: make the list from the completions that already exist.
  useEffect(() => {
    if (store && celebrated === null) void ensureCelebrationList(store).catch((error: unknown) => console.error('[celebration] list', error));
  }, [store, celebrated]);

  useEffect(() => {
    if (store && trophies === null) void ensureTrophyList(store).catch((error: unknown) => console.error('[celebration] trophies', error));
  }, [store, trophies]);

  const noteQuery = useCallback((s: DataStore) => (readerId ? loadDueNote(s, readerId) : Promise.resolve(null)), [readerId]);
  const { data: noteData } = useDataQuery(noteQuery, ['parent_notes', 'note_views', 'read_events', 'reader_journeys', 'readers']);
  // Thanked here just now: hidden at once, before its record is written.
  const [thanked, setThanked] = useState<string | null>(null);
  const recorded = noteData?.recorded.join('|');
  useEffect(() => {
    if (recorded !== undefined) pruneGuard(new Set(recorded ? recorded.split('|') : []));
  }, [recorded]);

  // A custom journey's celebration waits for the custom journeys, so its first paint is already right.
  const customs = useCustomJourneyList();
  // Developer tools → "Play finale": a pretend finished journey, over the developer tools.
  const preview = useFinalePreview();

  // A finish that was playing doesn't wait behind the sign-in screen or the grown-up area.
  const away = !readerId || path === '/' || isGrownUpPath(path);
  useEffect(() => {
    if (away) stopFinish();
  }, [away]);

  if (preview) {
    const { journey, first, run } = preview;
    const key = `preview-${run}`;
    if (isPaper(journey)) return <FinishCelebration key={key} journey={journey} canSkip={!first} onPlayed={() => {}} onLeave={endFinalePreview} onDone={endFinalePreview} />;
    return <JourneyCelebration key={key} journey={journey} onDone={endFinalePreview} />;
  }
  // Grown-ups have no journeys and no parties (1.66.0): what they finished stays stored and waits, uncelebrated.
  if (away || paused || active?.id !== readerId || active.kind === 'grown_up') return null;
  const waiting = nextFinish(due, record);
  if (waiting) {
    const { id, journey_id } = waiting.finish;
    const resolved = resolveWhenLoaded(journey_id, customs);
    if (!resolved.ready) return null;
    const { journey } = resolved;
    const later = () => putOff(due.map((j) => j.id));
    if (waiting.show === 'ask') return <FinishQuestion key={id} journey={journey} onSee={() => startFinish(id)} onLater={later} />;
    const done = () => {
      markCelebrated(id);
      forgetFinish(id);
      navigate('/journeys');
    };
    if (journey && isPaper(journey)) return <FinishPlay key={id} id={id} journey={journey} onLeave={later} onDone={done} />;
    return <JourneyCelebration key={id} journey={journey} onDone={done} />;
  }
  const trophy = trophies && earned ? earned.find((t) => !trophies.has(t.key)) : undefined;
  if (trophy) return <TrophyCelebration key={trophy.key} trophyKey={trophy.key} title={trophy.title} />;
  const note = noteData?.note;
  const key = note ? noteViewId(note.id, readerId) : null;
  if (note && key && key !== thanked && !isGuarded(key)) {
    return (
      <NoteCard
        key={key}
        note={note}
        author={noteData.author}
        onDone={() => {
          markShown(key);
          setThanked(key);
          if (store) void store.markNoteSeen(note.id, readerId).catch((error: unknown) => console.error('[notes] seen', error));
        }}
      />
    );
  }
  return null;
}

/** A finish on this device: whether it can be skipped is settled when it starts (its own medal counts as played). */
function FinishPlay({ id, journey, onLeave, onDone }: { id: string; journey: ResolvedJourney; onLeave: () => void; onDone: () => void }) {
  const [canSkip] = useState(() => hasPlayed(id));
  return <FinishCelebration journey={journey} canSkip={canSkip} onPlayed={() => markPlayed(id)} onLeave={onLeave} onDone={onDone} />;
}

const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/**
 * A parent note, full screen: the sticker, the note in large type, who it's from, "Read it to me"
 * (the browser's speech, an English voice; hidden where there is none) and "Thank you!", which
 * closes it and records that the child saw it.
 */
function NoteCard({ note, author, onDone }: { note: ParentNote; author: Reader | null; onDone: () => void }) {
  const t = strings.notes;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [speech] = useState(canSpeak);

  useEffect(() => {
    focusQuietly(button.current);
    return () => {
      if (canSpeak()) window.speechSynthesis.cancel();
    };
  }, []);

  const readAloud = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(note.text);
    utterance.lang = 'en';
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('en'));
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  };

  return (
    <CelebrationDialog labelledBy={titleId} onCancel={onDone} className="note-card">
      <div className="celebration__body note-card__body">
        <h2 id={titleId} className="visually-hidden">
          {t.cardLabel}
        </h2>
        {note.sticker && (
          <span className="note-card__sticker" aria-hidden="true">
            {note.sticker}
          </span>
        )}
        <p className="note-card__text">{note.text}</p>
        <p className="note-card__from">
          {author ? (
            <>
              <span className="avatar" aria-hidden="true">
                {author.avatar}
              </span>{' '}
              {fmt(t.from, { name: author.display_name })}
            </>
          ) : (
            t.fromGrownUps
          )}
        </p>
        <div className="note-card__actions">
          {speech && (
            <button type="button" className="btn btn--big" onClick={readAloud}>
              <span aria-hidden="true">🔊</span> {t.readToMe}
            </button>
          )}
          <button ref={button} type="button" className="btn btn--big btn--accent" onClick={onDone}>
            {t.thankYou}
          </button>
        </div>
      </div>
    </CelebrationDialog>
  );
}

/** "🏆 Whole set read!": confetti (a message only with reduced motion), once per reader and set. */
function TrophyCelebration({ trophyKey, title }: { trophyKey: string; title: string }) {
  const t = strings.collections;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const done = () => markTrophyCelebrated(trophyKey);

  useEffect(() => {
    focusQuietly(button.current);
  }, []);
  const [confetti] = useState(() => !prefersReducedMotion());
  useConfetti(confetti);

  return (
    <CelebrationDialog labelledBy={titleId} onCancel={done}>
      <div className="celebration__body">
        <span className="celebration__badge" aria-hidden="true">
          🏆
        </span>
        <h2 id={titleId} className="celebration__title">
          {t.trophy}
        </h2>
        <p className="kid-lead">{fmt(t.trophyBody, { title })}</p>
        <button ref={button} type="button" className="btn btn--big btn--accent" data-toast-clear="if-room" onClick={done}>
          {t.trophyNext}
        </button>
      </div>
    </CelebrationDialog>
  );
}

/**
 * The finale's scene (1.27.0): its own lazy chunk, loaded only for a finished journey. If it can't
 * load (offline before it was cached, a chunk gone after an update), there's simply no finale:
 * the celebration never fails with it.
 */
const JourneyFinale = lazy(() =>
  import('./JourneyFinale').catch((error: unknown) => {
    console.error('[celebration] finale', error);
    return { default: FinaleUnavailable };
  }),
);

function FinaleUnavailable({ onMissing }: { onMissing: () => void }) {
  useEffect(() => onMissing(), [onMissing]);
  return null;
}

interface CelebrationProps {
  /** The finished journey (the completed record's journey, resolved), or undefined: the plain 🏆. */
  journey: ResolvedJourney | undefined;
  /** "Next" (or Escape on the card): the only way out, and the only thing that marks it celebrated. */
  onDone: () => void;
}

/**
 * A finished journey's celebration, for the journeys not in cut paper (src/journeys/finale.ts,
 * docs/journeys.md "Finale"; a paper one's is FinishCelebration.tsx): first the
 * finale, the journey's scene gliding to its finish end (JourneyFinale), then the party: the title
 * and "N books" on a journey-colour card over the scene, with confetti. A tap, Enter, Space,
 * Escape or Back during the finale skips to the party; they never finish it. Only "Next" (or
 * Escape on the card) does, and not in the first FINALE_NEXT_GUARD_MS after the card appears (so
 * the tap that skipped can't also finish it). With no scene, no art in time, or the system's
 * reduced motion, the party comes at once, as before 1.27.0. Developer tools → "Play finale" plays
 * it too (finalePreview.ts), with an onDone that marks nothing.
 */
function JourneyCelebration({ journey, onDone }: CelebrationProps) {
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan] = useState(() =>
    // Every resolved journey has its theme's scene (a unit test checks); JourneyFinale reports one without.
    finalePlan({ hasScene: journey !== undefined, decor: readStackDecor(), reducedMotion: prefersReducedMotion() }),
  );
  const [state, setState] = useState(() => initialFinale(plan));
  const send = useCallback((event: FinaleEvent) => setState((s) => finaleStep(s, event, plan)), [plan]);
  const visible = useDocumentVisible();
  const artReady = useRef(false);
  const partyAt = useRef<number | null>(null);
  const { phase } = state;
  const inFinale = phase !== 'party';

  // The finale starts once its art is there and the tab is visible (whichever comes last). A tab
  // hidden while it plays goes straight to the party (the finished picture, confetti once visible).
  const tryStart = useCallback(() => {
    if (artReady.current && documentVisible()) send('start');
  }, [send]);
  const onSlow = useCallback(() => send('slow'), [send]);
  const onMissing = useCallback(() => send('art-timeout'), [send]);
  const onArtReady = useCallback(() => {
    artReady.current = true;
    tryStart();
  }, [tryStart]);
  useEffect(() => {
    const onVisibility = () => (documentVisible() ? tryStart() : send('hidden'));
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [send, tryStart]);

  // No art within FINALE_ART_WAIT_MS of the tab being visible: no finale, today's celebration.
  useEffect(() => {
    if (phase !== 'waiting' || !visible) return;
    const timer = window.setTimeout(() => {
      if (!artReady.current) send('art-timeout');
    }, FINALE_ART_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [phase, visible, send]);

  // Playing: the party when its time comes.
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setTimeout(() => send('end'), plan.partyAtMs);
    return () => window.clearTimeout(timer);
  }, [phase, plan, send]);

  // Back (or Forward) during the finale skips it; the app's own redirects (the journey screen
  // sending the reader to the gallery as the journey completes) don't.
  useEffect(() => {
    if (!inFinale) return;
    const onHash = () => {
      if (!lastHashChangeFromApp()) send('skip');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [inFinale, send]);

  // Focus: the dialog itself during the finale (Enter and Space reach it), "Next" once the card is up.
  useEffect(() => {
    if (inFinale) {
      focusQuietly(dialog.current);
      return;
    }
    partyAt.current = performance.now();
    focusQuietly(button.current);
  }, [inFinale]);

  // Confetti once the party starts, only while the tab is visible (never into an empty room).
  useConfetti(!inFinale && visible && plan.confetti && !prefersReducedMotion());

  const finish = () => {
    if (canFinish(performance.now(), partyAt.current)) onDone();
  };
  const skip = () => {
    if (inFinale) send('skip');
  };

  const scene = state.scene && journey !== undefined && plan.mode !== 'skip';
  return (
    <CelebrationDialog
      ref={dialog}
      labelledBy={titleId}
      style={journey ? journeyStyle(journey) : undefined}
      onCancel={() => (inFinale ? skip() : finish())}
      onClick={skip}
      onKeyDown={(event) => {
        if (inFinale && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          skip();
        }
      }}
    >
      {scene && (
        <Suspense fallback={null}>
          <JourneyFinale journey={journey} plan={plan} phase={phase} onReady={onArtReady} onSlow={onSlow} onMissing={onMissing} />
        </Suspense>
      )}
      {inFinale ? (
        // The title is there from the start, for screen readers; the card comes with the party.
        <h2 id={titleId} className="visually-hidden">
          {celebrationTitle(journey)}
        </h2>
      ) : (
        <MedalCard ref={button} journey={journey} titleId={titleId} card={scene} onNext={finish} />
      )}
    </CelebrationDialog>
  );
}
