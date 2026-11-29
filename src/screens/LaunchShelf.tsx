import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { launchBookColours } from '../launch/launchPalette';
import { LAUNCH_BOOKS_PER_ROW, LAUNCH_TIMING, launchZoom, launchZoomTransform, type LaunchZoom } from '../launch/launchRule';
import type { LaunchShown } from '../launch/useLaunch';
import './launchShelf.css';

/** The books' sizes (% of their shelf's width and height): two rows of nine, varied. */
const BOOK_SIZES: readonly (readonly [width: number, height: number])[] = [
  [9, 80], [11, 94], [7.5, 70], [12, 88], [10, 96], [8.5, 74], [13, 86], [8, 78], [11, 92],
  [12, 90], [8, 76], [10, 96], [9, 82], [13, 72], [7.5, 94], [11, 84], [9.5, 88], [10, 78],
];

/** Books with a pale band across the spine (every third, starting with the second). */
const hasBand = (index: number) => index % 3 === 1;

/**
 * The splash's header (docs/launch.md): a bookcase that, on a cold start of the app, assembles and
 * fills with books (Full: about 1.3 s, large in the middle of the screen, then it zooms out into its
 * place, all in 1.8 s; Reduced: the books fade in, about 0.6 s, no zoom), then stays as the finished
 * shelf. The state is the splash's (useLaunch). Decorative: hidden from screen readers, never takes
 * a tap, no text.
 *
 * The zoom (1.28.0): measured before the first paint (its finished box and the view, launchZoom),
 * then one Web Animations transform on the case from large to its place, with fill backwards, so its
 * resting style is the finished shelf and cancelling it is finishing it. No will-change of its own:
 * the animation promotes the case only while it runs.
 */
export function LaunchShelf({
  shown,
  zoom = false,
  onZoom,
  onEnd,
  colours = null,
}: {
  shown: LaunchShown;
  /** Its animations have all finished (not called when they're cut short: a skip, a setting). */
  onEnd?: () => void;
  /** Whether it may zoom out (Full): it reports whether it does through onZoom, before the first paint. */
  zoom?: boolean;
  onZoom?: (zoom: LaunchZoom | null) => void;
  colours?: readonly string[] | null;
}) {
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const onZoomRef = useRef(onZoom);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onZoomRef.current = onZoom;
    onEndRef.current = onEnd;
  });

  // While it plays: over when every animation in it has finished (they start with the first frame
  // the browser shows, which on a slow cold start comes well after this effect).
  useEffect(() => {
    const el = root.current;
    if (shown === 'done' || !el || typeof el.getAnimations !== 'function') return;
    const animations = el.getAnimations({ subtree: true });
    if (animations.length === 0) return;
    let live = true;
    Promise.all(animations.map((animation) => animation.finished)).then(
      () => {
        if (live) onEndRef.current?.();
      },
      () => {
        // Cancelled (a skip, a setting): the splash has already finished it.
      },
    );
    return () => {
      live = false;
    };
  }, [shown]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!zoom || !el || typeof el.animate !== 'function') return;
    const root = document.documentElement;
    const start = launchZoom(el.getBoundingClientRect(), { width: root.clientWidth, height: root.clientHeight });
    onZoomRef.current?.(start);
    if (!start) return;
    const t = LAUNCH_TIMING;
    const animation = el.animate([{ transform: launchZoomTransform(start) }, { transform: 'none' }], {
      delay: t.zoomStart,
      duration: t.zoom,
      easing: 'ease-in-out',
      fill: 'backwards',
    });
    return () => animation.cancel();
  }, [zoom]);

  const bookColours = launchBookColours(colours);
  const books = (row: 0 | 1) =>
    BOOK_SIZES.slice(row * LAUNCH_BOOKS_PER_ROW, (row + 1) * LAUNCH_BOOKS_PER_ROW).map(([width, height], k) => {
      const i = row * LAUNCH_BOOKS_PER_ROW + k;
      return (
        <span
          key={i}
          className={`launch-shelf__book${hasBand(i) ? ' launch-shelf__book--band' : ''}`}
          style={{ width: `${width}%`, height: `${height}%`, background: bookColours[i], '--i': i } as CSSProperties}
        />
      );
    });

  return (
    <div ref={root} className={`launch-shelf launch-shelf--${shown}`} data-launch={shown} aria-hidden="true">
      <div ref={box} className="launch-shelf__case">
        <span className="launch-shelf__back" />
        <span className="launch-shelf__side launch-shelf__side--left" />
        <span className="launch-shelf__side launch-shelf__side--right" />
        <span className="launch-shelf__board launch-shelf__board--top" style={{ '--i': 0 } as CSSProperties} />
        <span className="launch-shelf__board launch-shelf__board--middle" style={{ '--i': 1 } as CSSProperties} />
        <span className="launch-shelf__board launch-shelf__board--bottom" style={{ '--i': 2 } as CSSProperties} />
        <span className="launch-shelf__row launch-shelf__row--upper">{books(0)}</span>
        <span className="launch-shelf__row launch-shelf__row--lower">{books(1)}</span>
      </div>
    </div>
  );
}
