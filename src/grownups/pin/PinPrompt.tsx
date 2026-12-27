import { useEffect, useState } from 'react';
import type { DataStore } from '../../data';
import { fmt, strings } from '../../strings';
import {
  NO_PIN_ATTEMPTS,
  afterWrongPin,
  formatWait,
  pinTriesLeft,
  pinWaitLeft,
  readPinAttempts,
  writePinAttempts,
  type PinAttempts,
} from '../pinAttempts';
import { PinPad } from './PinPad';

const t = strings.grownups.pin;

interface PinPromptProps {
  store: DataStore;
  /** The screen's heading, when this is a whole screen rather than a sheet. */
  title?: string;
  reason?: string;
  /** `pinHash` is the stored hash it was checked against. */
  onPass: (pinHash: string) => void;
  /** Shows "Forgot the PIN?" (not offered on a child's screen). */
  onForgot?: () => void;
  /** "Forgot the PIN?" is open over it (PinPad). */
  covered?: boolean;
  /** A way out under the pad ("Cancel" on a child's screen), beside the keys in the landscape band. */
  cancel?: { label: string; onCancel: () => void };
}

/**
 * "Enter the household PIN". Wrong PINs count on this device (pinAttempts.ts): after the 5th
 * comes a wait that doubles with each further wrong PIN, shown as a countdown with the pad off.
 */
export function PinPrompt({ store, title, reason, onPass, onForgot, covered, cancel }: PinPromptProps) {
  const [attempts, setAttempts] = useState<PinAttempts>(() => readPinAttempts());
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const waitLeft = pinWaitLeft(attempts, now);

  // Count down while waiting (a reload or another tab keeps the same wait).
  useEffect(() => {
    if (attempts.lockedUntil === null) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (attempts.lockedUntil !== null && current >= attempts.lockedUntil) {
        clearInterval(id);
        setMessage(null);
      }
    }, 250);
    return () => clearInterval(id);
  }, [attempts.lockedUntil]);

  const submit = async (pin: string) => {
    // Another tab may have counted wrong PINs meanwhile.
    const current = readPinAttempts();
    if (pinWaitLeft(current, Date.now()) > 0) {
      setAttempts(current);
      setNow(Date.now());
      return;
    }
    setBusy(true);
    setMessage(null);
    let right: boolean;
    let pinHash: string | null;
    try {
      // Read first: if the PIN changes meanwhile (another device), this hash opens no window for it.
      pinHash = (await store.getCurrentHousehold()).parent_pin_hash;
      right = await store.verifyHouseholdPin(pin);
    } catch (error) {
      console.error('[pin] verify failed', error);
      setBusy(false);
      setMessage(t.failed);
      return;
    }
    setBusy(false);
    if (right && pinHash) {
      writePinAttempts(NO_PIN_ATTEMPTS);
      onPass(pinHash);
      return;
    }
    const next = afterWrongPin(current, Date.now());
    writePinAttempts(next);
    setAttempts(next);
    setNow(Date.now());
    const left = pinTriesLeft(next);
    setMessage(next.lockedUntil ? null : left > 0 ? fmt(left === 1 ? t.triesLeft.one : t.triesLeft.other, { count: left }) : t.wrong);
  };

  // "Forgot the PIN?" and a way out go with the pad (under the keys, or beside them in the
  // landscape band).
  const forgot =
    onForgot || cancel ? (
      <>
        {onForgot && (
          <button type="button" className="btn btn--quiet" onClick={onForgot}>
            {t.forgot}
          </button>
        )}
        {cancel && (
          <button type="button" className="btn btn--quiet" onClick={cancel.onCancel}>
            {cancel.label}
          </button>
        )}
      </>
    ) : null;
  return (
    <>
      {waitLeft > 0 ? (
        <div className="gate">
          {title && <h1 className="kid-title gate__title">{title}</h1>}
          <div className="gate__wait" role="timer" aria-live="polite">
            <p className="gate__question">{t.waitTitle}</p>
            <p className="gate__countdown">{formatWait(waitLeft)}</p>
            <p>{fmt(t.wait, { time: formatWait(waitLeft) })}</p>
          </div>
          {forgot && <div className="gate__after">{forgot}</div>}
        </div>
      ) : (
        <PinPad
          title={title}
          label={t.enter}
          reason={reason}
          message={message}
          busy={busy ? t.checking : null}
          covered={covered}
          onSubmit={(pin) => void submit(pin)}
          after={forgot}
        />
      )}
    </>
  );
}
