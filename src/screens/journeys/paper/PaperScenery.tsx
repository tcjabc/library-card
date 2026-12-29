import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import {
  climbedAt,
  isClose,
  layerAt,
  layerTop,
  layoutOf,
  move,
  onDown,
  passerPlace,
  scrollForStep,
  zoomScale,
  type Layer,
  type LayerPiece,
  type PaperScene,
  type Piece,
  type Tier,
  type TravellerArt,
  type TravellerPlace,
} from '../../../journeys/paperScene';
import { HOP_MS } from '../../../journeys/travelDriver';
import type { Pictures } from './pictures';
import { rowPlace, skyTransform, stepOrder, wholeSky } from './paperStyle';
import type { Scroller } from './usePaperFrames';

/**
 * The pieces of a journey in cut paper (docs/journeys.md, "Paper art"), put together by the journey
 * screen (PaperJourney.tsx), the finish (PaperFinale.tsx) and the developer pages. What's in them is the
 * journey's scene (paperScene.ts). Back to front: the sky and the layers behind (fixed, moved slower than
 * the page), the world (in the page, so the browser scrolls it), and what passes in front (fixed, moved
 * faster). Only transforms and opacity change; the pictures' blur and shadows are baked in.
 */

/** How long the zoom takes (ms). */
const ZOOM_MS = 800;
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';

export interface View {
  width: number;
  height: number;
  /** The track's middle, from the view's left edge, when it isn't the view's own (px). */
  centre?: number;
}

interface SceneProps {
  scene: PaperScene;
  steps: number;
  step: number;
  tier: Tier;
  zoomed: boolean;
  /** The bar's height, kept clear when zoomed out (px). */
  bar: number;
  view: View;
  pictures: Pictures;
  scroller: RefObject<Scroller | null>;
}

/** The track's middle, across the world's box. */
const CENTRE = 'var(--paper-centre, 50%)';

/** One picture in its place: from the track's middle, or from its layer's. */
export function PieceArt({ piece, pictures, middle = CENTRE, className = '' }: { piece: Piece; pictures: Pictures; middle?: string; className?: string }) {
  const own = pictures.size(piece.pic);
  const { x = 0, y, w = own.width, h = own.height, edge, tile, stretch, onward, flip, fill, near, sway } = piece;
  const across = tile === 'x' || stretch;
  const style: CSSProperties = { top: y, height: h, backgroundImage: pictures.background(piece.pic) };
  if (onward) Object.assign(style, { left: `calc(${middle} + ${x}px)`, backgroundSize: `${own.width}px ${own.height}px`, backgroundRepeat: 'repeat' });
  else if (!across) Object.assign(style, edge ? { [edge < 0 ? 'left' : 'right']: x, width: w } : { left: `calc(${middle} + ${x - w / 2}px)`, width: w });
  if (tile === 'x') Object.assign(style, { backgroundSize: `${own.width}px ${h}px`, backgroundPosition: `calc(50% + ${x}px) 0`, backgroundRepeat: 'repeat-x' });
  if (tile === 'y') Object.assign(style, { backgroundSize: `${w}px ${own.height}px`, backgroundPosition: '0 100%', backgroundRepeat: 'repeat-y' });
  if (flip) style.transform = 'scaleX(-1)';
  return (
    <>
      <div className={`paper-piece${across ? ' paper-piece--across' : ''}${onward ? ' paper-piece--onward' : ''}${near ? ' paper-piece--near' : ''}${sway ? ' paper-piece--sway' : ''}${className}`} style={style} />
      {/* Its picture's colour going on below it, from a hair's breadth up, so no gap shows. */}
      {fill && <div className={`paper-piece paper-piece--across${className}`} style={{ top: y + h - 1, height: fill.h, backgroundColor: `var(${fill.token})` }} />}
    </>
  );
}

/** A layer's piece, put where the view's size says: with its cap, when it goes on down. */
function placeInLayer(scene: PaperScene, layer: Layer, { on, ...piece }: LayerPiece, steps: number, viewHeight: number, pictures: Pictures): Piece[] {
  const own = pictures.size(piece.pic).height;
  if (!on) return [{ ...piece, y: layerTop(scene, layer, piece, piece.h ?? own, steps, viewHeight) }];
  const y = Math.round(layerTop(scene, layer, piece, 0, steps, viewHeight));
  return [{ ...piece, pic: on.cap, tile: undefined, y: y - pictures.size(on.cap).height }, { ...piece, y, h: onDown(scene, layer, y, own, steps, viewHeight) }];
}

const LayerArt = memo(function LayerArt({ scene, layer, steps, height, pictures }: { scene: PaperScene; layer: Layer; steps: number; height: number; pictures: Pictures }) {
  return layer.pieces?.(steps).flatMap((piece, i) => placeInLayer(scene, layer, piece, steps, height, pictures).map((placed, k) => <PieceArt key={`${i} ${k}`} piece={placed} pictures={pictures} middle="50%" />));
}, samePictures);

/** Drawn again only when something it shows changes: `pictures` is a new object on every render. */
function samePictures<T extends { pictures: Pictures }>(a: T, b: T): boolean {
  return (Object.keys(b) as (keyof T)[]).every((key) => (key === 'pictures' ? a.pictures.loaded.size === b.pictures.loaded.size : a[key] === b[key]));
}

/**
 * What's behind the track. Fixed to the view. Still, it shows the reader's step's place (or `restTop`),
 * or stays exactly where it was if it had been following the page (a slow device: no jump).
 */
export function PaperBackdrop({ scene, steps, step, tier, zoomed, view, pictures, scroller, restTop }: Omit<SceneProps, 'bar'> & { restTop?: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const still = tier === 'still';
  const followed = useRef(false);
  const rest = restTop ?? scrollForStep(scene, step, steps, view.height);

  useLayoutEffect(() => {
    const box = scroller.current;
    const el = holder.current;
    if (!box || !el) return;
    const sky = el.querySelector<HTMLElement>('.paper-back__sky');
    const layers = [...el.querySelectorAll<HTMLElement>('.paper-back__layer')];
    const place = (scrollTop: number) => {
      const climbed = climbedAt(scene, scrollTop, steps, view.height);
      if (sky && scene.sky.span > 1) sky.style.transform = zoomed ? wholeSky(scene) : skyTransform(scene, scrollTop, steps, view.height);
      layers.forEach((layer, i) => {
        layer.style.transform = move(0, layerAt(scene.layers[i], climbed));
      });
    };
    if (still) {
      if (!followed.current) place(rest);
      return;
    }
    followed.current = true;
    place(box.scrollTop);
    return onScroll(box, place);
  }, [scene, scroller, steps, still, rest, view.height, zoomed]);

  const layerAtIndex = (layer: Layer, i: number) => (
    <div key={i} className={`paper-back__layer${layer.repeat ? ' paper-back__layer--repeat' : ''}`} data-layer={i} style={layer.repeat && { top: -layer.repeat.period }}>
      {layer.repeat ? (
        <div className="paper-piece paper-back__repeat" style={{ backgroundImage: pictures.background(layer.repeat.pic), backgroundSize: `${layer.repeat.width}px ${layer.repeat.period}px` }} />
      ) : (
        <LayerArt scene={scene} layer={layer} steps={steps} height={view.height} pictures={pictures} />
      )}
    </div>
  );
  // The open sky's own layers come first, and stay when it's zoomed out.
  const air = scene.layers.filter((layer) => layer.air).length;
  return (
    <div ref={holder} className={`paper-back${zoomed ? ' paper-back--wide' : ''}`} aria-hidden="true">
      <div className="paper-piece paper-back__sky" style={{ height: `${scene.sky.span * 100}%`, backgroundImage: pictures.background(scene.sky.pic) }} />
      {scene.layers.slice(0, air).map(layerAtIndex)}
      <div className="paper-back__close-up">{scene.layers.slice(air).map((layer, i) => layerAtIndex(layer, air + i))}</div>
      <div className="paper-back__wide">
        {scene.wide.map(({ pic, h, most, up = 0, x }) => {
          const own = pictures.size(pic);
          const tall = Math.min(h, view.height * most);
          const wide = (tall * own.width) / own.height;
          return (
            <div
              key={`${pic} ${x} ${up}`}
              className="paper-back__far-off"
              style={{
                bottom: `${up * 100}%`,
                height: tall,
                backgroundImage: pictures.background(pic),
                backgroundSize: `${wide}px 100%`,
                ...(x === undefined ? { left: 0, right: 0 } : { left: `calc(${x * 100}% - ${wide / 2}px)`, width: wide, backgroundRepeat: 'no-repeat' }),
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Calls `place` before the next frame after the box scrolls; the position is read in the event, written in the frame. */
function onScroll(box: Scroller, place: (scrollTop: number) => void): () => void {
  let frame = 0;
  let top = 0;
  const run = () => {
    frame = 0;
    place(top);
  };
  const heard = () => {
    top = box.scrollTop;
    if (!frame) frame = requestAnimationFrame(run);
  };
  box.addEventListener('scroll', heard, { passive: true });
  return () => {
    box.removeEventListener('scroll', heard);
    cancelAnimationFrame(frame);
  };
}

/** The world, the steps and the traveller: in the page, inside the scrolling box. */
export function PaperWorld({ scene, steps, step, tier, zoomed, bar, view, pictures, scroller }: SceneProps) {
  const world = useRef<HTMLDivElement>(null);
  const still = tier === 'still';
  const { height } = layoutOf(scene, steps);
  const scale = zoomScale(scene, steps, view.height, bar);

  // Zoomed out: the whole world shrinks onto the bottom of the view, wherever the page is scrolled to.
  const wasZoomed = useRef(zoomed);
  useLayoutEffect(() => {
    const el = world.current;
    const box = scroller.current;
    if (!el || !box) return;
    const small = `translate3d(0, ${box.scrollTop + view.height - height * scale}px, 0) scale(${scale})`;
    el.style.transform = zoomed ? small : '';
    // The ground reaches the view's edges at the small size too, but only while it's wanted: a wider
    // one makes the whole scrolling layer wider.
    const changed = wasZoomed.current !== zoomed;
    wasZoomed.current = zoomed;
    const gliding = changed && !still;
    el.classList.toggle('paper-world--wide', zoomed || gliding);
    if (!gliding) return;
    const full = 'translate3d(0, 0, 0) scale(1)';
    const zoom = el.animate({ transform: zoomed ? [full, small] : [small, full] }, { duration: ZOOM_MS, easing: EASE });
    zoom.onfinish = () => el.classList.toggle('paper-world--wide', zoomed);
    return () => zoom.cancel();
  }, [zoomed, step, steps, height, scale, view.height, still, scroller]);

  return (
    <div ref={world} className="paper-world" style={{ height, '--paper-scale': scale } as CSSProperties}>
      <Track scene={scene} steps={steps} step={step} pictures={pictures} arriving />
      <Steps scene={scene} steps={steps} step={step} pictures={pictures} />
      <Traveller scene={scene} steps={steps} step={step} tier={tier} pictures={pictures} />
    </div>
  );
}

interface TrackProps {
  scene: PaperScene;
  steps: number;
  step: number;
  pictures: Pictures;
  /** The step's own pictures take their colour as the traveller reaches it. */
  arriving?: boolean;
}

/** The world's scenery and every step's own pictures. */
export const Track = memo(function Track({ scene, steps, step, pictures, arriving = false }: TrackProps) {
  const layout = layoutOf(scene, steps);
  const { plain } = layout;
  const all = Array.from({ length: steps }, (_, i) => steps - i);
  const own = (i: number, read: boolean, colouring = false) =>
    layout.step(i, read).map((piece, k) => <PieceArt key={`${i} ${k}${read ? ' read' : ''}`} piece={piece} pictures={pictures} className={colouring ? ' paper-piece--arriving' : ''} />);
  return (
    <div aria-hidden="true">
      {plain && !pictures.background(plain.track.without) && <div className="paper-track" style={{ top: plain.track.y, height: plain.track.h }} />}
      {plain && !pictures.background(plain.ground.without) && <div className="paper-plain-ground" style={{ top: plain.ground.y }} />}
      {layout.under.map((piece, i) => (
        <PieceArt key={`under ${i}`} piece={piece} pictures={pictures} />
      ))}
      {all.map((i) => (i === step && arriving ? [own(i, false), own(i, true, true)] : own(i, i <= step)))}
      {layout.over.map((piece, i) => (
        <PieceArt key={`over ${i}`} piece={piece} pictures={pictures} />
      ))}
    </div>
  );
}, samePictures);

/** A step's number, on its paper disc when the scene has one of its own. */
export function StepNumber({ scene, step, read, pictures }: { scene: PaperScene; step: number; read: boolean; pictures: Pictures }) {
  const { numbers } = scene;
  const picture = numbers && pictures.background(read ? numbers.read : numbers.unread);
  return (
    <span className={`paper-art paper-step__disc${numbers && !picture ? ' paper-step__disc--plain' : ''}`} style={{ backgroundImage: picture }} aria-hidden="true">
      {step}
    </span>
  );
}

/** The steps' numbers only (the developer pages, and the finish). */
export function Steps({ scene, steps, step, pictures, quiet = false }: { scene: PaperScene; steps: number; step: number; pictures: Pictures; quiet?: boolean }) {
  return (
    <ol className="paper-steps" reversed={scene.direction === 'up'}>
      {stepOrder(scene, steps).map((i) => (
        <li
          key={i}
          className={`paper-step${i <= step ? ' paper-step--read' : ''}`}
          style={rowPlace(scene, i, steps)}
          aria-label={quiet ? undefined : String(i)}
          aria-current={!quiet && i === step ? 'step' : undefined}
        >
          <StepNumber scene={scene} step={i} read={i <= step} pictures={pictures} />
        </li>
      ))}
    </ol>
  );
}

interface TravellerProps {
  scene: PaperScene;
  steps: number;
  step: number;
  tier: Tier;
  pictures: Pictures;
  /** The reader's avatar. */
  badge?: ReactNode;
  /** Where it is on its way, for the art it wears: the start or the way, by its step, unless the finish says so. */
  place?: TravellerPlace;
  /** The journey screen moves it itself, from the start (useTraveller.ts): the parts it moves. */
  driven?: TravellerParts;
  onTap?: () => void;
}

export interface TravellerParts {
  body: RefObject<HTMLDivElement | null>;
  turn: RefObject<HTMLDivElement | null>;
  face: RefObject<HTMLSpanElement | null>;
}

/** The traveller: at rest at its step, moving to the next when the step changes. */
export function Traveller({ scene, steps, step, tier, pictures, badge, place = step <= 0 ? 'start' : 'way', driven, onTap }: TravellerProps) {
  const own: TravellerParts = { body: useRef<HTMLDivElement>(null), turn: useRef<HTMLDivElement>(null), face: useRef<HTMLSpanElement>(null) };
  const { body, turn, face } = driven ?? own;
  const last = useRef({ steps, step });
  const { traveller } = scene;
  const { rest } = layoutOf(scene, steps);
  const at = rest(driven ? 0 : step);
  const still = tier === 'still' || driven !== undefined;

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { steps, step };
    if (before.steps !== steps || before.step === step || still || !body.current || !turn.current) return;
    const from = rest(before.step);
    const to = rest(step);
    const hop = body.current.animate({ transform: traveller.path(from, to).map((p) => move(p.x, p.y)) }, { duration: HOP_MS, easing: 'cubic-bezier(0.35, 0, 0.45, 1)' });
    if (!traveller.turns) return () => hop.cancel();
    // It looks where it's going, and turns round once it's there.
    const turning = [{ transform: `scaleX(${from.side})` }, { transform: `scaleX(${from.side})`, offset: 0.85 }, { transform: `scaleX(${to.side})` }];
    const facing = [turn.current, face.current].map((el) => el?.animate(turning, { duration: HOP_MS + 150 }));
    return () => {
      hop.cancel();
      facing.forEach((animation) => animation?.cancel());
    };
  }, [traveller, rest, step, steps, still, body, turn, face]);

  const ambient = tier === 'full' || tier === 'no-close';
  const { box } = traveller;
  const side = traveller.turns ? at.side : 1;
  const breathing = ambient && traveller.idle === 'breathe' ? ' paper-traveller__art--breathing' : '';
  const some = traveller.art.some((art) => pictures.background(art.pic));
  const art = (list: readonly TravellerArt[]) =>
    list.map(({ pic, x, y, when, idle }) => {
      const { width, height } = pictures.size(pic);
      return (
        <div
          key={pic}
          className={`paper-art paper-traveller__art${breathing}${ambient && idle ? ` paper-traveller__art--${idle}` : ''}`}
          data-when={when?.join(' ')}
          style={{
            left: x - width / 2 - box.x,
            top: y - box.y,
            width,
            height,
            // About its feet.
            transformOrigin: `50% ${-y}px`,
            backgroundImage: pictures.background(pic),
            opacity: !driven && when && !when.includes(place) ? 0 : undefined,
          }}
        />
      );
    });
  return (
    <div ref={body} className={`paper-traveller${driven ? ' paper-traveller--driven' : ''}`} style={{ top: at.y, marginLeft: at.x }} aria-hidden="true">
      <div ref={turn} className={`paper-traveller__turn${onTap ? ' paper-traveller__turn--tap' : ''}`} onClick={onTap} style={{ left: box.x, top: box.y, width: box.w, height: box.h, transform: `scaleX(${side})` }}>
        <div className={`paper-traveller__body${ambient && traveller.idle === 'bob' ? ' paper-traveller__body--bobbing' : ''}`}>
          {!some && <span className="paper-traveller__plain">{traveller.emoji}</span>}
          {art(traveller.art.filter((a) => !a.front))}
          {badge && (
            <div
              className="paper-badge"
              style={{
                left: traveller.badge.x - box.x - traveller.badge.size / 2,
                top: traveller.badge.y - box.y - traveller.badge.size / 2,
                width: traveller.badge.size,
                height: traveller.badge.size,
                fontSize: traveller.badge.font ?? traveller.badge.size * 0.62,
              }}
            >
              {/* Turned with the traveller, and back: the avatar itself never shows in a mirror. */}
              <span ref={face} className="paper-badge__face" style={{ transform: `scaleX(${side})` }}>
                {badge}
              </span>
            </div>
          )}
          {art(traveller.art.filter((a) => a.front))}
        </div>
      </div>
    </div>
  );
}

/** Which passers a layer holds: the journey screen draws most behind its numbers and covers, close things over them. */
export type FrontKind = 'all' | 'behind' | 'close';

const passing = (scene: PaperScene, steps: number, tier: Tier, kind: FrontKind) =>
  scene.passers(layoutOf(scene, steps)).filter((p) => (isClose(p) ? tier === 'full' && kind !== 'behind' : kind !== 'close'));

/** What passes in front of the track, moved faster than the page. */
export function PaperFront({ scene, steps, tier, zoomed, view, pictures, scroller, kind = 'all' }: Omit<SceneProps, 'step' | 'bar'> & { kind?: FrontKind }) {
  const front = useRef<HTMLDivElement>(null);
  const shown = zoomed || tier === 'still' ? [] : passing(scene, steps, tier, kind);
  const ambient = tier === 'full' || tier === 'no-close';

  useLayoutEffect(() => {
    const box = scroller.current;
    const holder = front.current;
    if (!box || !holder || zoomed || tier === 'still') return;
    const list = passing(scene, steps, tier, kind);
    const place = (scrollTop: number) => {
      list.forEach((p, i) => {
        const el = holder.children[i] as HTMLElement | undefined;
        if (!el) return;
        const where = passerPlace(p, scrollTop, view.width, view.height, view.centre);
        el.hidden = where === null;
        if (where) el.style.transform = move(where.x - p.w / 2, where.y - p.h / 2);
      });
    };
    place(box.scrollTop);
    return onScroll(box, place);
  }, [scene, scroller, steps, tier, zoomed, view, kind]);

  return (
    <div ref={front} className="paper-front" aria-hidden="true">
      {shown.map((p, i) => (
        <div key={i} className="paper-passer" hidden style={{ width: p.w, height: p.h }}>
          <PasserArt idle={ambient ? p.idle : undefined} flip={p.flip} picture={pictures.background(p.pic)} />
        </div>
      ))}
    </div>
  );
}

/** What fills a passer's box; its own small movement is on it, the way past on the box. */
export function PasserArt({ idle, flip, picture }: { idle?: string; flip?: boolean; picture?: string }) {
  const art = <div className={`paper-art paper-passer__art${idle ? ` paper-passer__art--${idle}` : ''}`} style={{ backgroundImage: picture }} />;
  return flip ? <div className="paper-passer__flip">{art}</div> : art;
}
