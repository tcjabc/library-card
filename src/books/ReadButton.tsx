import type { MouseEvent } from 'react';
import { fmt, strings } from '../strings';
import { Icon } from '../ui/Icon';
import { readButtonState } from './readFlow';

/**
 * "I read this!" (never read), "Read again!" (read before), or "⏳ Waiting for a grown-up" (a
 * read waiting to be checked: no more reads of this book until then).
 */
export function ReadButton({
  title,
  count,
  disabled,
  waiting = false,
  onRead,
}: {
  title: string;
  /** Confirmed reads only. */
  count: number;
  disabled?: boolean;
  waiting?: boolean;
  onRead: (click: MouseEvent<HTMLButtonElement>) => void;
}) {
  const t = strings.shelf;
  const state = readButtonState(count, waiting, disabled);
  if (state.kind === 'waiting') {
    return (
      <button type="button" className="btn read-toggle read-toggle--waiting" aria-label={fmt(strings.reads.waitingLabel, { title })} disabled>
        <span aria-hidden="true">⏳</span>
        {strings.reads.waiting}
      </button>
    );
  }
  const isRead = state.kind === 'again';
  return (
    <button
      type="button"
      className={`btn read-toggle${isRead ? ' read-toggle--on' : ''}`}
      aria-label={fmt(isRead ? t.readAgainLabel : t.readLabel, { title })}
      disabled={state.disabled}
      onClick={onRead}
    >
      <span aria-hidden="true">{isRead ? '🔁' : '⭐'}</span>
      {isRead ? t.readAgain : t.readFirst}
    </button>
  );
}

/**
 * The read state as badges: ✓ (×N) once read, ⏳ while a read waits for a grown-up's check. In a
 * List row, on a cover in the Covers view, and in the book focus view.
 */
export function ReadState({ count, waiting }: { count: number; waiting: boolean }) {
  const t = strings.shelf;
  return (
    <>
      {count > 0 && (
        <span className={count > 1 ? 'read-state read-state--many' : 'read-state'} role="img" aria-label={count > 1 ? fmt(t.readCount, { count }) : t.readStateLabel}>
          <Icon name="tick" />
          {count > 1 && <span>{fmt(t.readTimes, { count })}</span>}
        </span>
      )}
      {waiting && (
        <span className="read-state read-state--waiting" role="img" aria-label={strings.reads.waiting}>
          ⏳
        </span>
      )}
    </>
  );
}
