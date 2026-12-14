import { useMemo, type CSSProperties, type ReactNode, type Ref, type TransitionEvent } from 'react';
import type { SpinePalette } from '../../staircase/spineFill';
import { largerCoverUrl } from '../bookFocus';
import { pivotOrigin, poseTransform, type BookGeometry, type Pose } from './book3d';
import { ShelfCover } from './ShelfCover';
import { SpineFace, type SpineBook } from './SpineRow';
import { spineFillOf } from './spinePaint';

interface StageProps {
  /** The camera, on screen (px). */
  eye: { x: number; y: number };
  perspective: number;
  /** More classes: the dialog's own stage, hidden, fading. */
  className?: string;
  /** The layer that follows the row while the book goes back into it (SpineShelf moves it). */
  trackRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}

/**
 * The 3D book's layer: fixed over the whole screen (so nothing inside a scroller holds 3D), with
 * the camera's perspective on its one moving layer. Never in the accessibility tree: the row's
 * listbox is the control.
 */
export function BookStage({ eye, perspective, className = '', trackRef, children }: StageProps) {
  return (
    <div className={`book3d-stage${className ? ` ${className}` : ''}`} aria-hidden="true">
      <div
        ref={trackRef}
        className="book3d-stage__track"
        style={{
          perspective: `${perspective}px`,
          perspectiveOrigin: `${eye.x.toFixed(1)}px ${eye.y.toFixed(1)}px`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

interface BookProps {
  book: SpineBook;
  palette: SpinePalette;
  geometry: BookGeometry;
  pose: Pose;
  /** Move to a new pose over this long (ms; 0: at once). */
  durationMs: number;
  /** Hidden (another copy, or the focus view's own cover, shows instead). */
  hidden?: boolean;
  onTap?: () => void;
  /** The pose transition has ended. */
  onDone?: () => void;
  /** Told the cover's shape once its picture has loaded. */
  onAspect?: (aspect: number) => void;
}

/**
 * The book as a CSS 3D box (book3d.ts has the geometry): its spine the flat spine's face, its
 * front cover the cover's picture (the shelf's cover: its colour at once, the -M copy, then the
 * sharper -L one faded in; a picture without CORS is fine here, CSS only draws it), page edges
 * on top and at the back, the back cover in the spine's colour.
 */
export function Book3D({ book, palette, geometry: g, pose, durationMs, hidden = false, onTap, onDone, onAspect }: BookProps) {
  const fill = useMemo(() => spineFillOf(book, palette), [book, palette]);
  const style = {
    left: g.left,
    top: g.top,
    width: g.width,
    height: g.height,
    transform: poseTransform(pose),
    transformOrigin: pivotOrigin(g),
    transition: durationMs > 0 ? `transform ${Math.round(durationMs)}ms var(--ease-glide)` : 'none',
    visibility: hidden ? 'hidden' : undefined,
    '--book3d-depth': `${g.depth.toFixed(1)}px`,
    '--book3d-fill': fill,
  } as CSSProperties;
  const onEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && event.propertyName === 'transform') onDone?.();
  };
  return (
    <div className={`book3d${onTap ? ' book3d--tappable' : ''}`} style={style} onClick={onTap} onTransitionEnd={onEnd}>
      <SpineFace book={book} palette={palette} className={`spine__book book3d__face book3d__spine${book.set ? ' book3d__spine--set' : ''}`} />
      <span className="book3d__face book3d__cover">
        <ShelfCover
          title={book.title}
          coverUrl={book.coverUrl}
          seed={book.seed}
          room={{ width: g.depth, height: g.height }}
          eager
          largeUrl={largerCoverUrl(book.coverUrl)}
          onAspect={onAspect}
        />
      </span>
      <span className="book3d__face book3d__back" style={{ backgroundColor: fill }} />
      <span className="book3d__face book3d__head" />
      <span className="book3d__face book3d__edge" />
    </div>
  );
}
