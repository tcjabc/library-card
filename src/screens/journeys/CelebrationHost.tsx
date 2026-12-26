import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { earnedTrophies, ensureTrophyList, markTrophyCelebrated, useTrophyList } from '../../collections/trophies';
import { noteViewId, useDataQuery, type DataStore, type ParentNote, type Reader } from '../../data';
import { dueNote, firstReadMoments, journeyMoments } from '../../notes/due';
import { isGuarded, markShown, pruneGuard } from '../../notes/guard';
import { isGrownUpPath } from '../../grownups/session';
import { ensureCelebrationList, markCelebrated, nextCelebration, useCelebrationList } from '../../journeys/celebration';
import { FINALE_ART_WAIT_MS, canFinish, finalePlan, finaleStep, initialFinale, type FinaleEvent } from '../../journeys/finale';
import { resolveWhenLoaded, type ResolvedJourney } from '../../journeys/resolve';
import { useCustomJourneyList } from '../../journeys/useCustomJourneys';
import { lastHashChangeFromApp, navigate, useHashPath } from '../../router';
import { useActiveReader, useActiveReaderId } from '../../session/activeReader';
import { fmt, strings } from '../../strings';
import { readStackDecor } from '../../staircase/decorSetting';
import { confettiBurst, prefersReducedMotion } from '../../ui/confetti';
import { focusQuietly, quietDialogStart } from '../../ui/quietFocus';
import { openModal } from '../../ui/topLayer';
import { documentVisible, useDocumentVisible } from '../../ui/useDocumentVisible';
import { endFinalePreview, useFinalePreview } from './finalePreview';
import { journeyStyle } from './journeyStyle';
import './journeys.css';

const BURSTS = 6;
const BURST_EVERY_MS = 450;

/**
 * Full-screen "You reached the top!" over whatever screen the reader is on, for a finished
 * journey this device hasn't celebrated yet (journeys/celebration.ts), however it was finished:
 * here, in another tab, or on another device through sync. Dismissing it marks it celebrated on
 * this device. Not shown in the grown-up area.
 *
 * With no journey to celebrate, a collection trophy ("Whole set read!") the reader holds and this
 * device hasn't celebrated (src/collections/trophies.ts) shows the same way, once. After those, a
 * child's due parent note (src/notes/due.ts), one at a time.
 */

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
export function CelebrationHost() {
  const readerId = useActiveReaderId();
  const path = useHashPath();
  const { celebrated, paused } = useCelebrationList();
  const query = useCallback((s: DataStore) => (readerId ? s.listJourneyHistory(readerId) : Promise.resolve([])), [readerId]);
  const { data: history, store } = useDataQuery(query, ['reader_journeys']);

  // First run of this version: make the list from the completions that already exist.
  useEffect(() => {
    if (store && celebrated === null) void ensureCelebrationList(store).catch((error: unknown) => console.error('[celebration] list', error));
  }, [store, celebrated]);

  const trophies = useTrophyList();
  const trophyQuery = useCallback((s: DataStore) => (readerId ? earnedTrophies(s, readerId) : Promise.resolve([])), [readerId]);
  const { data: earned } = useDataQuery(trophyQuery, ['collections', 'books', 'read_events', 'home_items']);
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

  if (preview) return <JourneyCelebration key={`preview-${preview.run}`} journey={preview.journey} onDone={endFinalePreview} />;
  if (!readerId || path === '/' || isGrownUpPath(path) || paused) return null;
  const due = celebrated && history ? nextCelebration(history, celebrated) : null;
  if (due) {
    const resolved = resolveWhenLoaded(due.journey_id, customs);
    if (!resolved.ready) return null;
    return (
      <JourneyCelebration
        key={due.id}
        journey={resolved.journey}
        onDone={() => {
          markCelebrated(due.id);
          navigate('/journeys');
        }}
      />
    );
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
    if (prefersReducedMotion()) return;
    let fired = 0;
    const fire = () => {
      confettiBurst({ x: window.innerWidth * (0.15 + Math.random() * 0.7), y: window.innerHeight * (0.15 + Math.random() * 0.45) }, { size: 'big' });
      fired += 1;
    };
    fire();
    const timer = setInterval(() => (fired < BURSTS ? fire() : clearInterval(timer)), BURST_EVERY_MS);
    return () => clearInterval(timer);
  }, []);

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
 * A finished journey's celebration (src/journeys/finale.ts, docs/journeys.md "Finale"): first the
 * finale, the journey's scene gliding to its finish end (JourneyFinale), then the party: the title
 * and "N books" on a journey-colour card over the scene, with confetti. A tap, Enter, Space,
 * Escape or Back during the finale skips to the party; they never finish it. Only "Next" (or
 * Escape on the card) does, and not in the first FINALE_NEXT_GUARD_MS after the card appears (so
 * the tap that skipped can't also finish it). With no scene, no art in time, or the system's
 * reduced motion, the party comes at once, as before 1.27.0. Developer tools → "Play finale" plays
 * it too (finalePreview.ts), with an onDone that marks nothing.
 */
function JourneyCelebration({ journey, onDone }: CelebrationProps) {
  const t = strings.journey;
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
  // On the squirrel's badge (the paper Redwood).
  const { reader } = useActiveReader();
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

  // Confetti once the party starts, BURSTS in all, only while the tab is visible (never into an
  // empty room): hidden part-way, the rest follow when it's back.
  const fired = useRef(0);
  useEffect(() => {
    if (inFinale || !visible || !plan.confetti || prefersReducedMotion()) return;
    const fire = () => {
      confettiBurst(
        { x: window.innerWidth * (0.15 + Math.random() * 0.7), y: window.innerHeight * (0.15 + Math.random() * 0.45) },
        { size: 'big' },
      );
      fired.current += 1;
    };
    if (fired.current === 0) fire();
    const timer = setInterval(() => {
      if (fired.current < BURSTS) fire();
      else clearInterval(timer);
    }, BURST_EVERY_MS);
    return () => clearInterval(timer);
  }, [inFinale, visible, plan]);

  const finish = () => {
    if (canFinish(performance.now(), partyAt.current)) onDone();
  };
  const skip = () => {
    if (inFinale) send('skip');
  };

  const down = journey?.direction === 'down';
  const title = down ? t.celebrateDown : t.celebrateUp;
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
          <JourneyFinale journey={journey} avatar={reader?.avatar} plan={plan} phase={phase} onReady={onArtReady} onSlow={onSlow} onMissing={onMissing} />
        </Suspense>
      )}
      {inFinale ? (
        // The title is there from the start, for screen readers; the card comes with the party.
        <h2 id={titleId} className="visually-hidden">
          {title}
        </h2>
      ) : (
        <div className={`celebration__body${scene ? ' celebration__body--card' : ''}`}>
          <span className="celebration__badge" aria-hidden="true">
            {journey?.emoji ?? '🏆'}
          </span>
          <h2 id={titleId} className="celebration__title">
            {title}
          </h2>
          {journey && <p className="kid-lead">{fmt(t.celebrateBody, { journey: journey.title, steps: journey.steps })}</p>}
          <button ref={button} type="button" className="btn btn--big btn--accent" data-toast-clear="if-room" onClick={finish}>
            {t.celebrateNext}
          </button>
        </div>
      )}
    </CelebrationDialog>
  );
}

interface CelebrationDialogProps {
  labelledBy: string;
  style?: CSSProperties;
  /** Escape, or the browser closing the dialog by itself (Back on newer Android Chrome). */
  onCancel: () => void;
  onClick?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  className?: string;
  children: ReactNode;
  ref?: RefObject<HTMLDialogElement | null>;
}

/**
 * The full-screen celebration as a modal dialog, so it opens above any sheet that is open (a set
 * sheet stays open while the last book's read is confirmed) and the page behind stays still.
 * Escape is a cancel (onCancel). If the browser closes it by itself (newer Android Chrome's Back
 * can close a modal dialog without a cancel event), it opens again and that counts as a cancel
 * too, so it never sits closed with the page still locked.
 */
function CelebrationDialog({ labelledBy, style, onCancel, onClick, onKeyDown, className, children, ref }: CelebrationDialogProps) {
  const own = useRef<HTMLDialogElement>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });
  useEffect(() => {
    const dialog = own.current;
    if (!dialog) return;
    if (!dialog.open) {
      openModal(dialog);
      quietDialogStart(dialog);
    }
    const cancel = (event: Event) => {
      event.preventDefault();
      onCancelRef.current();
    };
    const closed = () => {
      // A close left over from before (React's development double run opens it again): nothing to do.
      if (dialog.open || !dialog.isConnected) return;
      openModal(dialog);
      onCancelRef.current();
    };
    dialog.addEventListener('cancel', cancel);
    dialog.addEventListener('close', closed);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.removeEventListener('cancel', cancel);
      dialog.removeEventListener('close', closed);
      if (dialog.open) dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={(el) => {
        own.current = el;
        if (ref) ref.current = el;
      }}
      tabIndex={-1}
      className={`celebration${className ? ` ${className}` : ''}`}
      aria-labelledby={labelledBy}
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {children}
    </dialog>
  );
}
