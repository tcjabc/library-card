import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { fmt, strings } from '../../strings';
import { useReducedMotion } from '../../ui/useReducedMotion';
import type { SpineShelfBook } from './SpineShelf';
import { swipeOf, tierForKey, tierPlaces, tierToward, TIERS, type Tier } from './tiers';

const t = strings.dev;

/** What a tier's shelf is handed: whether it is the one in view (at rest), and the hooks back. */
export interface TierWire {
  active: boolean;
  onParked: (ms: number) => void;
  onSelected: (book: SpineShelfBook | null) => void;
  onUpDown: (key: 'ArrowUp' | 'ArrowDown') => void;
}

export interface TierContent {
  /** The handle's name ("Library", "Mine") and how many books the tier holds. */
  name: string;
  count: number;
  /** The tier's shelf (a SpineShelf wired with `wire`), or its loading or empty state. */
  render: (wire: TierWire) => ReactNode;
}

type Phase = { kind: 'rest' } | { kind: 'parking'; from: Tier } | { kind: 'start'; from: Tier } | { kind: 'glide'; from: Tier };

/** The --duration-tier-glide token (ms), for the glide's fallback end. */
function glideMs(): number {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--duration-tier-glide').trim();
  const x = parseFloat(v);
  return Number.isFinite(x) ? (v.endsWith('ms') ? x : x * 1000) : 420;
}

/**
 * #/dev/shelf's two tiers (prototype; tiers.ts): My Bookshelf below, the Library above it, one in
 * view at a time, each keeping its own place in its row and its own selected book (both stay
 * mounted; the one out of view is hidden). It starts on Mine. A swipe down (or Up, or the Library
 * handle) goes up to the Library, a swipe up (Down, Mine) comes back: the book out goes back into
 * its row, the rows glide (--duration-tier-glide), then the new tier's book comes out. Reduced
 * motion: the tiers crossfade. The handles are a tablist (the tiers its panels); a live region
 * names the tier and its selected book.
 *
 * The row scrolls only sideways (touch-action: pan-x on the view), so the browser never pans or
 * pulls the page down (Safari 15.4 has no overscroll-behavior: the page is fixed and never
 * scrolls); a swipe that is mostly vertical is read from pointer events, a diagonal one stays the
 * row's. Nothing here reads a swipe inside a dialog (the focus view's swipe down closes it).
 */
export function TwoTierShelf({ tiers }: { tiers: Record<Tier, TierContent> }) {
  const [shown, setShown] = useState<Tier>('mine');
  const [phase, setPhase] = useState<Phase>({ kind: 'rest' });
  const [announce, setAnnounce] = useState('');
  const reduced = useReducedMotion();
  const id = useId();
  const view = useRef<HTMLDivElement>(null);
  const titles = useRef<Record<Tier, string | null>>({ mine: null, library: null });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Focus goes to the new tier's row once it shows (Up / Down on the row, or focus in the tier leaving). */
  const focusRow = useRef(false);
  const live = useRef({ shown, phase, tiers });
  useLayoutEffect(() => {
    live.current = { shown, phase, tiers };
  });

  useEffect(() => () => clearTimeout(timer.current), []);

  const startGlide = useCallback((from: Tier) => {
    clearTimeout(timer.current);
    setPhase((p) => (p.kind === 'parking' && p.from === from ? { kind: 'start', from } : p));
  }, []);

  /** Go to tier `to`: the book out goes back into its row first (its shelf says how long), then the rows glide. */
  const switchTo = useCallback(
    (to: Tier, withFocus = false) => {
      const { shown: from, phase: now } = live.current;
      if (to === from || now.kind !== 'rest') return;
      // From the row's keys, or with focus anywhere in the tier going out of view (it hides): to the new row.
      focusRow.current = withFocus || !!view.current?.contains(document.activeElement);
      setShown(to);
      setPhase({ kind: 'parking', from });
      // A tier with no shelf (loading, empty) has no book to put back: glide straight away.
      clearTimeout(timer.current);
      timer.current = setTimeout(() => startGlide(from), 60);
    },
    [startGlide],
  );

  const onParked = useCallback(
    (ms: number) => {
      const p = live.current.phase;
      if (p.kind !== 'parking') return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => startGlide(p.from), ms);
    },
    [startGlide],
  );

  // The start frame (the new tier just out of view, nothing moving), then the glide, then rest.
  useEffect(() => {
    if (phase.kind === 'start') {
      if (focusRow.current) {
        focusRow.current = false;
        view.current?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${live.current.shown}`)} [role="listbox"]`)?.focus({ preventScroll: true });
      }
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setPhase((p) => (p.kind === 'start' ? { kind: 'glide', from: p.from } : p)));
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    if (phase.kind === 'glide') {
      // Ends on the new tier's transitionend; in any case once its time is up.
      const done = setTimeout(() => setPhase({ kind: 'rest' }), (reduced ? 0 : glideMs()) + 200);
      return () => clearTimeout(done);
    }
  }, [phase, id, reduced]);

  // At rest on a new tier: say which, and its selected book.
  const wasShown = useRef(shown);
  useEffect(() => {
    if (phase.kind !== 'rest' || wasShown.current === shown) return;
    wasShown.current = shown;
    const name = live.current.tiers[shown].name;
    const title = titles.current[shown];
    setAnnounce(title ? fmt(t.spineTierAnnounce, { tier: name, title }) : fmt(t.spineTierAnnounceEmpty, { tier: name }));
  }, [phase, shown]);

  // A swipe mostly up or down over the shelf switches tiers (not inside a dialog, not mid-switch).
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    let start: { id: number; x: number; y: number; t: number } | null = null;
    let swallowUntil = 0;
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button > 0 || (e.target as Element).closest('dialog') || live.current.phase.kind !== 'rest') {
        start = null;
        return;
      }
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const onUp = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const way = swipeOf(e.clientX - start.x, e.clientY - start.y, e.timeStamp - start.t);
      start = null;
      const to = way && tierToward(live.current.shown, way);
      if (!to) return;
      // The tap that ends the swipe selects nothing.
      swallowUntil = e.timeStamp + 400;
      switchTo(to);
    };
    // The browser took the touch over (a sideways scroll of the row): not a swipe.
    const onCancel = () => {
      start = null;
    };
    const onClick = (e: MouseEvent) => {
      if (e.timeStamp > swallowUntil) return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('pointerdown', onDown, { passive: true });
    el.addEventListener('pointerup', onUp, { passive: true });
    el.addEventListener('pointercancel', onCancel, { passive: true });
    el.addEventListener('click', onClick, true);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('click', onClick, true);
    };
  }, [switchTo]);

  // Each tier's selected title (for the live region), kept without a render.
  const onSelectedMine = useCallback((book: SpineShelfBook | null) => {
    titles.current.mine = book?.title ?? null;
  }, []);
  const onSelectedLibrary = useCallback((book: SpineShelfBook | null) => {
    titles.current.library = book?.title ?? null;
  }, []);

  const onUpDown = useCallback(
    (key: 'ArrowUp' | 'ArrowDown') => {
      const to = tierForKey(live.current.shown, key);
      if (to) switchTo(to, true);
    },
    [switchTo],
  );

  // The tablist: Up / Down (and Left / Right, Home / End) move between the handles and switch (automatic activation).
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = TIERS.indexOf(shown);
    const next =
      event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? Math.max(0, at - 1) : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? Math.min(TIERS.length - 1, at + 1) : event.key === 'Home' ? 0 : event.key === 'End' ? TIERS.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const to = TIERS[next];
    switchTo(to);
    document.getElementById(`${id}-tab-${to}`)?.focus();
  };

  const moving = phase.kind === 'start' || phase.kind === 'glide';
  const from = phase.kind === 'rest' ? shown : phase.from;
  const placeOf = (tier: Tier) => {
    if (phase.kind === 'parking') return { y: 0, shown: tier === from };
    if (phase.kind === 'rest') return tierPlaces(tier, shown, shown, 'end');
    return tierPlaces(tier, from, shown, phase.kind === 'start' ? 'start' : 'end');
  };
  const styleOf = (tier: Tier): CSSProperties => {
    const place = placeOf(tier);
    const style: CSSProperties = { visibility: place.shown ? undefined : 'hidden' };
    if (!moving) return style;
    if (reduced) {
      // Crossfade: the new tier fades in over the old one, which fades out.
      style.opacity = phase.kind === 'start' ? (tier === shown ? 0 : 1) : tier === shown ? 1 : 0;
      return style;
    }
    style.transform = `translate3d(0px, ${place.y * 100}%, 0px)`;
    return style;
  };

  return (
    <div className="spine-tiers">
      <div ref={view} className={`spine-tiers__view${moving ? ' spine-tiers__view--moving' : ''}`}>
        {TIERS.map((tier) => {
          const active = phase.kind === 'rest' && tier === shown;
          return (
            <div
              key={tier}
              id={`${id}-${tier}`}
              className={`spine-tier${phase.kind === 'glide' ? (reduced ? ' spine-tier--fading' : ' spine-tier--gliding') : ''}`}
              role="tabpanel"
              aria-labelledby={`${id}-tab-${tier}`}
              aria-hidden={!placeOf(tier).shown || undefined}
              style={styleOf(tier)}
              onTransitionEnd={(e) => {
                if (e.target === e.currentTarget && tier === shown && phase.kind === 'glide') setPhase({ kind: 'rest' });
              }}
            >
              <TierBody content={tiers[tier]} active={active} onParked={onParked} onSelected={tier === 'mine' ? onSelectedMine : onSelectedLibrary} onUpDown={onUpDown} />
            </div>
          );
        })}
      </div>
      <div className="spine-tiers__rail" role="tablist" aria-label={t.spineTierTabs} aria-orientation="vertical" onKeyDown={onTabKey}>
        {TIERS.map((tier) => {
          const { name, count } = tiers[tier];
          const on = tier === shown;
          return (
            <button
              key={tier}
              id={`${id}-tab-${tier}`}
              type="button"
              role="tab"
              className={`spine-tiers__tab spine-tiers__tab--${tier}`}
              aria-selected={on}
              aria-controls={`${id}-${tier}`}
              aria-label={fmt(count === 1 ? t.spineTierTabOne : t.spineTierTab, { tier: name, count })}
              tabIndex={on ? 0 : -1}
              onClick={() => switchTo(tier)}
            >
              <span className="spine-tiers__name" aria-hidden="true">
                {name} {tier === 'library' ? '▲' : '▼'}
              </span>
              <span className="spine-tiers__count" aria-hidden="true">
                {count}
              </span>
            </button>
          );
        })}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

/** A tier's shelf (or its loading or empty state), handed whether it is in view and the hooks back. */
function TierBody({ content, ...wire }: { content: TierContent } & TierWire) {
  return content.render(wire);
}
