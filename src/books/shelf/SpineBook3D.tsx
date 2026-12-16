import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode, type RefObject, type TransitionEvent } from 'react';
import type { SpinePalette } from '../../staircase/spineFill';
import { largerCoverUrl } from '../bookFocus';
import type { BookBox, Rect, shadowPlace } from './book3d';
import { followSpines } from './followSpines';
import { ShelfCover } from './ShelfCover';
import { SpineFace, type SpineBook } from './SpineRow';
import { spineFillOf } from './spinePaint';

/**
 * The 3D books' layer in the row: a sibling of the scroller in the row's 3D space (never inside
 * the scroller, so nothing that scrolls or clips holds 3D), turned with the shelf. Never in the
 * accessibility tree: the row's listbox is the control.
 */
export function BookLayer({ children, layerRef, motionBooks, real }: { children: ReactNode; layerRef?: RefObject<HTMLDivElement | null>; motionBooks?: number; real?: number }) {
  // The Real 3D row (an experiment): `real` books past the screen's edge each side are real boxes too.
  const on = real !== undefined;
  return (
    <div ref={layerRef} className={on ? 'spine-row__layer spine-row__layer--real' : 'spine-row__layer'} aria-hidden="true" data-motion-books={motionBooks} data-real={on ? real : undefined}>
      {children}
    </div>
  );
}

/**
 * One book's track in the layer: follows the row from the scroll position it was measured at
 * (RowBooks moves it), and in it the follow box at its flat spine's place, which moves, rises
 * and grows as that spine does (followSpines; never set by React).
 */
export function BookTrack({ id, from, index, box, shadow, children }: { id: number; from: number; index: number; box: Rect; shadow?: ReactNode; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const follow = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    followSpines(follow.current?.closest<HTMLElement>('.spine-row') ?? null);
  }, [index]);
  // Measured again where the row now is (a book on its way back turned round): its box is there, so
  // the track starts from nothing (the row moves it on from here).
  useLayoutEffect(() => {
    if (track.current) track.current.style.transform = '';
  }, [from]);
  return (
    <div ref={track} className="book3d-track" data-book={id} data-scroll-from={from.toFixed(1)}>
      {shadow}
      <div ref={follow} className="book3d-follow" data-index={index} style={{ left: box.left, top: box.top, width: box.width, height: box.height }}>
        {children}
      </div>
    </div>
  );
}

/**
 * The row book's shadow on the plank (book3d.ts shadowPlace sizes it as the book is all the way
 * out; spineShelf.css draws it). Its transform and opacity follow the book a frame at a time
 * (RowBooks), never through React.
 */
export function BookShadow({ place }: { place: ReturnType<typeof shadowPlace> }) {
  return <span className="book3d-shadow" style={{ left: place.left, top: place.top, width: place.width, height: place.height }} />;
}

interface StageProps {
  /** The row's box on screen: the copy stands where the row's book did. */
  frame: Rect;
  /** The row's camera (px; its origin in the frame). */
  perspective: number;
  origin: { x: number; y: number };
  className?: string;
  children: ReactNode;
}

/** The focus view's own copy of the book: a layer over the dialog with a box at the row's place and the row's camera. */
export function BookStage({ frame, perspective, origin, className = '', children }: StageProps) {
  return (
    <div className={`book3d-stage${className ? ` ${className}` : ''}`} aria-hidden="true">
      <div
        className="book3d-frame"
        style={{
          left: frame.left,
          top: frame.top,
          width: frame.width,
          height: frame.height,
          perspective: `${perspective.toFixed(1)}px`,
          perspectiveOrigin: `${origin.x.toFixed(1)}px ${origin.y.toFixed(1)}px`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** One element's transform, its origin and its transition. */
export interface Part {
  transform: string;
  origin: string;
  transition: string;
}

interface BookProps {
  book: SpineBook;
  palette: SpinePalette;
  box: BookBox;
  /** Its box's top left in its layer (px). */
  place: { left: number; top: number };
  /**
   * The outer element (the flight's move) and the inner one (the flight's turn), with their
   * transitions. Left out for a row book: RowBooks writes both, and how much of its faces but the
   * spine show (--book3d-faces), a frame at a time.
   */
  outer?: Part;
  inner?: Part;
  /** Hidden (another copy, or the focus view's own cover, shows instead). */
  hidden?: boolean;
  /** Its cover's sharper copy fades in over it (the selected book's). */
  sharp?: boolean;
  /** The outer or inner element's transform transition has ended. */
  onOuterEnd?: () => void;
  onInnerEnd?: () => void;
  /** Told the cover's shape once its picture has loaded. */
  onAspect?: (aspect: number) => void;
  /**
   * Only the faces the row's camera can see (the Real 3D row, an experiment): its spine, its top
   * and its front cover (the side towards the camera on the turned shelf); no back, no fore-edge.
   */
  seen?: boolean;
}

const own = (event: TransitionEvent<HTMLElement>) => event.target === event.currentTarget && event.propertyName === 'transform';

/**
 * The book as a CSS 3D box (book3d.ts has the geometry): its spine the flat spine's face, its
 * front cover the cover's picture (the shelf's cover: its colour at once, the -M copy, then the
 * sharper -L one faded in; a picture without CORS is fine here, CSS only draws it), page edges
 * on top and at the back, the back cover in the spine's colour. Two elements: the outer one
 * moves it, the inner one tips (or turns) it, each with its own timing.
 */
export function Book3D({ book, palette, box, place, outer, inner, hidden = false, sharp = true, onOuterEnd, onInnerEnd, onAspect, seen = false }: BookProps) {
  const fill = useMemo(() => spineFillOf(book, palette), [book, palette]);
  // A row book's transforms are RowBooks' (written straight to it): only their origin here.
  const origin = `${(box.width / 2).toFixed(2)}px ${box.height.toFixed(2)}px 0px`;
  const style = {
    left: place.left,
    top: place.top,
    width: box.width,
    height: box.height,
    ...(outer ? { transform: outer.transform, transformOrigin: outer.origin, transition: outer.transition } : { transformOrigin: origin }),
    visibility: hidden ? 'hidden' : undefined,
    '--book3d-depth': `${box.depth.toFixed(1)}px`,
    '--book3d-fill': fill,
  } as unknown as CSSProperties;
  return (
    <div className={outer ? 'book3d' : 'book3d book3d--driven'} style={style} onTransitionEnd={(e) => own(e) && onOuterEnd?.()}>
      <div
        className="book3d__inner"
        style={inner ? { transform: inner.transform, transformOrigin: inner.origin, transition: inner.transition } : { transformOrigin: origin }}
        onTransitionEnd={(e) => own(e) && onInnerEnd?.()}
      >
        <SpineFace book={book} palette={palette} className={`spine__book book3d__face book3d__spine${book.set ? ' book3d__spine--set' : ''}`} />
        <span className="book3d__face book3d__cover">
          <ShelfCover
            title={book.title}
            coverUrl={book.coverUrl}
            seed={book.seed}
            room={{ width: box.depth, height: box.height }}
            eager
            largeUrl={sharp ? largerCoverUrl(book.coverUrl) : null}
            onAspect={onAspect}
          />
        </span>
        {!seen && <span className="book3d__face book3d__back" style={{ backgroundColor: fill }} />}
        <span className="book3d__face book3d__head" />
        {!seen && <span className="book3d__face book3d__edge" />}
      </div>
    </div>
  );
}
