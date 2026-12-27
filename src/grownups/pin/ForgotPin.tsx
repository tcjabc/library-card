import { useEffect, useState, type FormEvent } from 'react';
import type { DataStore } from '../../data';
import { fmt, strings } from '../../strings';
import { SYNC_ENABLED } from '../../sync/app';
import type { SyncService } from '../../sync/service';
import { useSync } from '../../sync/useSync';
import { ParentGate } from '../ParentGate';
import { formatWait, NO_PIN_ATTEMPTS, writePinAttempts } from '../pinAttempts';
import { WordsInput } from '../sync/WordsInput';
import { allWordsKnown, emptyWords } from '../sync/wordsLogic';
import { NewPin } from './NewPin';
// The word boxes' styles: this opens on the PIN screen too, before Grown-ups has loaded them.
import '../grownups.css';

const t = strings.grownups.pin;

/** How long a local-only household waits before its PIN goes. */
export const FORGOT_LOCAL_WAIT_MS = 60_000;

interface ForgotPinProps {
  store: DataStore;
  /** The new PIN is set, or the PIN was removed. */
  onDone: (outcome: 'changed' | 'removed') => void;
  onCancel: () => void;
}

/**
 * Forgot the PIN. Syncing: type the household's 12 words (they must be this device's
 * household), then choose a new PIN. Local-only: the multiplication question, so a child can't
 * just wait it out, then a minute (with a countdown, cancellable), then the PIN is removed.
 * Loaded only when needed (the word list).
 */
export default function ForgotPin({ store, onDone, onCancel }: ForgotPinProps) {
  const { service, status } = useSync();
  // Not known yet whether this device syncs: never the short way round by mistake.
  if (SYNC_ENABLED && !status) return <p className="muted">{strings.common.loading}</p>;
  return service && status && status.state !== 'off' ? <ForgotWithWords store={store} service={service} onDone={onDone} /> : <ForgotByWaiting store={store} onDone={onDone} onCancel={onCancel} />;
}

function ForgotWithWords({ store, service, onDone }: Pick<ForgotPinProps, 'store' | 'onDone'> & { service: SyncService }) {
  const [typed, setTyped] = useState(emptyWords);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [matched, setMatched] = useState(false);

  const check = async (event: FormEvent) => {
    event.preventDefault();
    if (!allWordsKnown(typed) || checking) return;
    setChecking(true);
    setProblem(null);
    const ok = await service.checkRecoveryWords(typed.join(' ')).catch(() => false);
    setChecking(false);
    if (ok) setMatched(true);
    else setProblem(t.forgotWrongWords);
  };

  if (matched) {
    return (
      <NewPin
        onSave={async (pin) => {
          await store.setHouseholdPin(pin);
          writePinAttempts(NO_PIN_ATTEMPTS);
          onDone('changed');
        }}
      />
    );
  }
  return (
    // The words beside what to do in the landscape band, with Check kept in view (base.css).
    <form className="stack forgot-words" onSubmit={(e) => void check(e)} noValidate>
      <p className="forgot-words__intro">{t.forgotWords}</p>
      <WordsInput words={typed} onChange={setTyped} />
      {problem && (
        <p className="alert alert--danger" role="alert">
          {problem}
        </p>
      )}
      <div className="row forgot-words__action">
        <button type="submit" className="btn btn--primary" disabled={!allWordsKnown(typed) || checking}>
          {checking ? t.forgotChecking : t.forgotCheck}
        </button>
      </div>
    </form>
  );
}

function ForgotByWaiting({ store, onDone, onCancel }: Pick<ForgotPinProps, 'store' | 'onDone' | 'onCancel'>) {
  const [answered, setAnswered] = useState(false);
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (until === null) return;
    let done = false;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until && !done) {
        done = true;
        clearInterval(id);
        store.clearHouseholdPin().then(
          () => {
            writePinAttempts(NO_PIN_ATTEMPTS);
            onDone('removed');
          },
          (error: unknown) => {
            console.error('[pin] remove failed', error);
            setFailed(true);
            setUntil(null);
          },
        );
      }
    }, 250);
    return () => clearInterval(id);
  }, [until, store, onDone]);

  if (!answered) return <ParentGate reason={t.forgotQuestion} onPass={() => setAnswered(true)} onCancel={onCancel} />;
  return (
    <div className="stack">
      <p>{t.forgotLocal}</p>
      {until === null ? (
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={() => setUntil(Date.now() + FORGOT_LOCAL_WAIT_MS)}>
            {t.forgotLocalStart}
          </button>
          <button type="button" className="btn" onClick={onCancel}>
            {strings.common.cancel}
          </button>
        </div>
      ) : (
        <>
          <p className="gate__countdown" role="timer" aria-live="polite">
            {fmt(t.forgotLocalCountdown, { time: formatWait(Math.max(0, until - now)) })}
          </p>
          <div className="row">
            <button type="button" className="btn" onClick={onCancel}>
              {strings.common.cancel}
            </button>
          </div>
        </>
      )}
      {failed && (
        <p className="alert alert--danger" role="alert">
          {t.failed}
        </p>
      )}
    </div>
  );
}
