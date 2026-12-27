import { lazy, Suspense, useCallback, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDataQuery, type DataStore } from '../data';
import { fmt, strings } from '../strings';
import { useSync } from '../sync/useSync';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { ParentGate } from './ParentGate';
import { NO_PIN_ATTEMPTS, writePinAttempts } from './pinAttempts';
import { askStep } from './pinPolicy';
import { NewPin } from './pin/NewPin';
import { PinPrompt } from './pin/PinPrompt';

const ForgotPin = lazy(() => import('./pin/ForgotPin'));
// Lazy, so a child's screens don't load the Grown-ups styles it brings.
const WriteDownWords = lazy(() => import('./pin/WriteDownWords').then((m) => ({ default: m.WriteDownWords })));

const t = strings.grownups.pin;

interface GrownUpAskProps {
  /** Above the PIN pad, e.g. "Enter the household PIN to confirm this read." */
  reason?: string;
  /** The screen's heading, when this is a whole screen rather than a sheet. */
  title?: string;
  /** "Back", under the pad. */
  cancelLabel: string;
  /**
   * The way into grown-up mode, not a check on a child's screen: offers "Forgot the PIN?", and a
   * synced household's first PIN is followed by its 12 words to write down.
   */
  entry?: boolean;
  /** Shown if the household can't be read, so no PIN can be checked. */
  whenBroken?: ReactNode;
  /** `pinHash` is the household's stored hash that was matched, or just made. */
  onPass: (pinHash: string) => void;
  onCancel: () => void;
}

const householdQuery = (s: DataStore) => s.getCurrentHousehold();

/**
 * "Is a grown-up here?", the one check behind every grown-up door: the household PIN. A household
 * without one sets it here first (the multiplication question once, then the PIN twice) and then
 * carries on. Passing opens nothing by itself: that's up to onPass.
 */
export function GrownUpAsk({ reason, title, cancelLabel, entry = false, whenBroken, onPass, onCancel }: GrownUpAskProps) {
  const { data: household, store, error } = useDataQuery(householdQuery, ['households']);
  const { service, status } = useSync();
  const toast = useToast();
  /** No PIN: the question was answered, so one can be chosen. */
  const [answered, setAnswered] = useState(false);
  /** The first PIN is being saved: its pad stays, though the household has a PIN by then. */
  const [saving, setSaving] = useState(false);
  const [forgot, setForgot] = useState(false);
  /** The first PIN is set (this hash): the words are being written down. */
  const [words, setWords] = useState<{ pinHash: string; words: string | null } | null>(null);
  // Once: the words' sheet can end twice (hidden, then left), and onPass may delete something.
  const passed = useRef(false);
  const pass = (pinHash: string, first = false) => {
    if (passed.current) return;
    passed.current = true;
    // Only now, not over the words: on a short screen it would hide some of them.
    if (first) toast({ message: t.saved });
    onPass(pinHash);
  };
  const closeForgot = useCallback(() => setForgot(false), []);

  const back = (
    <button type="button" className="btn btn--quiet" onClick={onCancel}>
      {cancelLabel}
    </button>
  );

  if (!household || !store) {
    if (!error) return <p className="muted">{strings.common.loading}</p>;
    return (
      <div className="stack">
        {title && <h1 className="kid-title">{title}</h1>}
        <p className="alert alert--danger" role="alert">
          {fmt(strings.grownups.storageError, { message: error.message })}
        </p>
        {whenBroken}
        <div className="row row--center">{back}</div>
      </div>
    );
  }

  const saveFirst = async (pin: string) => {
    // Another device may have set one meanwhile: that one counts, and is asked for.
    if ((await store.getCurrentHousehold()).parent_pin_hash) {
      setAnswered(false);
      return;
    }
    setSaving(true);
    try {
      await store.setHouseholdPin(pin);
      const pinHash = (await store.getCurrentHousehold()).parent_pin_hash;
      if (!pinHash) throw new Error('The PIN was not saved.');
      writePinAttempts(NO_PIN_ATTEMPTS);
      if (entry && service && status && status.state !== 'off') {
        setWords({ pinHash, words: null });
        const known = await service.recoveryWords().catch(() => null);
        setWords((w) => w && { ...w, words: known ?? null });
      } else {
        pass(pinHash, true);
      }
    } catch (e) {
      setSaving(false);
      throw e;
    }
  };

  const step = askStep({ hasPin: Boolean(household.parent_pin_hash), answered, saving });
  return (
    <>
      {step === 'choose' ? (
        <NewPin title={title} reason={t.firstWhy} onSave={saveFirst} after={back} />
      ) : step === 'pin' ? (
        <PinPrompt
          store={store}
          title={title}
          reason={reason}
          onPass={pass}
          onForgot={entry ? () => setForgot(true) : undefined}
          covered={forgot}
          cancel={{ label: cancelLabel, onCancel }}
        />
      ) : (
        <ParentGate title={title} reason={t.firstQuestion} onPass={() => setAnswered(true)} onCancel={onCancel} />
      )}
      {/* Outside the page: on the PIN screen (.gate-page) a sheet would take on the screen's own pad styles. */}
      {forgot && createPortal(
        <Sheet title={t.forgotTitle} onClose={closeForgot}>
          <Suspense fallback={<p className="muted">{strings.common.loading}</p>}>
            <ForgotPin
              store={store}
              onCancel={closeForgot}
              onDone={(outcome) => {
                setForgot(false);
                toast({ message: outcome === 'removed' ? t.removed : t.changed });
                if (outcome === 'removed') {
                  // The question was answered on the way: straight on to choosing a new one.
                  setAnswered(true);
                  return;
                }
                void store.getCurrentHousehold().then((now) => now.parent_pin_hash && pass(now.parent_pin_hash));
              }}
            />
          </Suspense>
        </Sheet>,
        document.body,
      )}
      {words && createPortal(
        <Sheet title={t.writeDownTitle} onClose={() => pass(words.pinHash, true)}>
          <Suspense fallback={<p className="muted">{strings.common.loading}</p>}>
            <WriteDownWords words={words.words} onDone={() => pass(words.pinHash, true)} onHidden={() => pass(words.pinHash, true)} />
          </Suspense>
        </Sheet>,
        document.body,
      )}
    </>
  );
}
