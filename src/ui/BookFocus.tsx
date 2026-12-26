import { useEffect, useId, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { dragSpeed, focusBackStep, largerCoverUrl, swipeCloses } from '../books/bookFocus';
import { TAP_SLOP } from '../staircase/sheetState';
import { strings } from '../strings';
import { BookCover } from './BookCover';
import { padClock, padReady } from './pressGuard';
import { focusQuietly, quietDialogStart } from './quietFocus';
import { openModal, topModal } from './topLayer';

interface BookFocusProps {
  title: string;
  authors: readonly string[];
  coverUrl: string | null;
  /** Picks the placeholder colour (the ISBN, as in the grid). */
  seed: string;
  /** Under the title: the read state, a loan's due chip, its borrower. */
  chips?: ReactNode;
  /** The view's buttons: "I read this!", and a library book's Renewed / Returned. */
  children: ReactNode;
  onClose: () => void;
  /** Focused again when the view closes: the cover that opened it. */
  returnFocus?: HTMLElement | null;
  /**
   * The spine shelf prototype's 3D book (#/dev/shelf): what stands in the cover's place (else the
   * book's cover), a layer drawn over the card (its 3D book flying in), more classes for the view
   * and the card's style (the cover's shape).
   */
  cover?: ReactNode;
  stage?: ReactNode;
  className?: string;
  cardStyle?: CSSProperties;
}

/** Marks the history entry the view keeps while open (with a number, so a second view's is its own). */
const HISTORY_KEY = 'bookFocus';
let lastEntry = 0;

interface Drag {
  pointer: number;
  startY: number;
  dy: number;
  moved: boolean;
  samples: { t: number; y: number }[];
}

/**
 * The book focus view (docs/layout.md): a tapped cover rises from the bottom into a card in the
 * middle of the screen, big, with the book's buttons beside it in the landscape bands or under it
 * upright. A modal dialog like Sheet (focus kept inside, Escape), with a history entry so Back
 * closes it (only the topmost dialog: the read sheet over it closes first). It closes with ✕, a tap
 * outside the card, Escape, Back or a swipe down. Mount it to open it, unmount to close.
 *
 * For a moment after it opens it ignores presses (pressGuard.ts), so the tap that opened it, or a
 * quick second one, can't land on "I read this!", which upright sits where the cover was.
 */
export function BookFocus({ title, authors, coverUrl, seed, chips, children, onClose, returnFocus, cover, stage, className, cardStyle }: BookFocusProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const openedAt = useRef(padClock());
  const returnTo = useRef(returnFocus);
  const drag = useRef<Drag | null>(null);
  /** The history entry: its number, and a pending step back when it is being left (React's StrictMode remounts). */
  const entry = useRef<{ id: number; leaving?: ReturnType<typeof setTimeout> } | null>(null);
  const closedByBack = useRef(false);

  // Open as a modal; Escape closes; the cover that opened it gets focus back.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) {
      openModal(el);
      quietDialogStart(el);
    }
    const back = returnTo.current;
    const onCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    el.addEventListener('cancel', onCancel);
    return () => {
      el.removeEventListener('cancel', onCancel);
      if (el.open) el.close();
      if (back?.isConnected) focusQuietly(back, { preventScroll: true });
    };
  }, []);

  // Back closes the topmost dialog: the view, or one opened over it (the read sheet).
  useEffect(() => {
    if (entry.current?.leaving !== undefined) {
      // Remounted straight away (StrictMode): the entry is still there.
      clearTimeout(entry.current.leaving);
      entry.current.leaving = undefined;
    } else {
      lastEntry += 1;
      entry.current = { id: lastEntry };
      window.history.pushState({ ...(window.history.state ?? {}), [HISTORY_KEY]: lastEntry }, '');
    }
    const own = entry.current;
    const onPop = () => {
      const step = focusBackStep(window.history.state?.[HISTORY_KEY] === own.id, topModal() === dialog.current);
      if (step === 'close-top') {
        window.history.pushState({ ...(window.history.state ?? {}), [HISTORY_KEY]: own.id }, '');
        // Sheet closes on its dialog's cancel event, as for Escape.
        topModal()?.dispatchEvent(new Event('cancel', { cancelable: true }));
      } else if (step === 'close') {
        closedByBack.current = true;
        onCloseRef.current();
      }
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (closedByBack.current) {
        entry.current = null;
        return;
      }
      // Closed some other way: leave the entry (unless the app moved on to another page meanwhile).
      own.leaving = setTimeout(() => {
        entry.current = null;
        if (window.history.state?.[HISTORY_KEY] === own.id) window.history.back();
      }, 0);
    };
  }, []);

  const setOffset = (dy: number, settling: boolean) => {
    const el = card.current;
    if (!el) return;
    el.classList.toggle('book-focus__card--settling', settling);
    el.style.transform = dy > 0 ? `translateY(${dy}px)` : '';
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag.current = { pointer: event.pointerId, startY: event.clientY, dy: 0, moved: false, samples: [{ t: event.timeStamp, y: event.clientY }] };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    d.dy = event.clientY - d.startY;
    d.samples.push({ t: event.timeStamp, y: event.clientY });
    if (d.samples.length > 12) d.samples.shift();
    if (!d.moved) {
      if (Math.abs(d.dy) < TAP_SLOP) return;
      d.moved = true;
      // From here the drag is the card's: the press under the finger doesn't click.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setOffset(Math.max(0, d.dy), false);
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    const height = card.current?.getBoundingClientRect().height ?? 0;
    if (!cancelled && swipeCloses(d.dy, dragSpeed(d.samples), height)) onCloseRef.current();
    else setOffset(0, true);
  };

  const large = largerCoverUrl(coverUrl);

  return (
    <dialog
      ref={dialog}
      className={className ? `book-focus ${className}` : 'book-focus'}
      aria-labelledby={titleId}
      onClickCapture={(event) => {
        // The tap that opened the view, or a quick second one: not a press on what's now under it.
        if (!padReady(openedAt.current)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onClick={(event) => {
        // A tap outside the card lands on the <dialog> element itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={card}
        className="book-focus__card"
        style={cardStyle}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, false)}
        onPointerCancel={(e) => endDrag(e, true)}
      >
        <button type="button" className="btn btn--round btn--quiet book-focus__close" aria-label={strings.common.close} onClick={onClose}>
          ✕
        </button>
        <div className="book-focus__cover">{cover ?? <BookCover title={title} coverUrl={coverUrl} seed={seed} fit="whole" largeUrl={large} eager />}</div>
        <BookFocusInfo titleId={titleId} title={title} authors={authors} chips={chips}>
          {children}
        </BookFocusInfo>
      </div>
      {stage}
    </dialog>
  );
}

interface BookFocusInfoProps {
  /** The title's id, for what it names (the dialog). */
  titleId?: string;
  title: string;
  authors: readonly string[];
  chips?: ReactNode;
  /** The book's buttons. */
  children: ReactNode;
}

/**
 * The focus view's details: the whole title, the authors, the chips and the book's buttons. The
 * focus view shows it beside or under the cover; the spine shelf prototype (#/dev/shelf) shows it
 * for the book in the middle of its row.
 */
export function BookFocusInfo({ titleId, title, authors, chips, children }: BookFocusInfoProps) {
  return (
    <div className="book-focus__info">
      <div className="book-focus__text">
        <h2 id={titleId} className="book-focus__title">
          {title}
        </h2>
        {authors.length > 0 && <p className="book-focus__author">{authors.join(', ')}</p>}
        {chips && <div className="book-focus__chips">{chips}</div>}
      </div>
      <div className="book-focus__actions">{children}</div>
    </div>
  );
}
