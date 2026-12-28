import type { CSSProperties } from 'react';
import type { JourneyId } from '../../../journeys/journeys';
import { visitTier } from '../../../journeys/paperScene';
import { useStackDecor } from '../../../staircase/decorSetting';
import { useReducedMotion } from '../../../ui/useReducedMotion';
import { homeArt } from './homeArt';
import { HOME_SCENES, homePictures, NO_JOURNEY, RUNGS, STEP_SPOTS, type GroundPiece, type Spot } from './homeScenes';
import { usePictures, type Pictures } from './pictures';
import './paper.css';

/**
 * Behind a child's home (screens/Hub.tsx): their journey's sky, its hero wearing their face, the last few
 * steps up to it, and the meadow every home stands in. All of it is still except the hero, which floats a
 * little if its journey's traveller does. It shows all at once, when its pictures are here.
 */
interface HomeSceneProps {
  theme: JourneyId | null;
  steps: number;
  step: number;
  avatar: string;
}

/** A spot on both kinds of screen, for hub.css to choose from and scale. */
function spot(pictures: Pictures, pic: string | undefined, tall: Spot, wide: Spot = tall): CSSProperties {
  const shape = pic ? pictures.size(pic) : { width: 1, height: 1 };
  const height = ([, , w, h]: Spot) => h ?? (w * shape.height) / shape.width;
  return {
    '--xt': tall[0],
    '--yt': tall[1],
    '--wt': tall[2],
    '--ht': height(tall),
    '--xw': wide[0],
    '--yw': wide[1],
    '--ww': wide[2],
    '--hw': height(wide),
    backgroundImage: pic && pictures.background(pic),
  } as CSSProperties;
}

export function HomeScene({ theme, steps, step, avatar }: HomeSceneProps) {
  const art = (theme && HOME_SCENES[theme]) || NO_JOURNEY;
  const pictures = usePictures(homeArt, homePictures(art));
  const { tier } = visitTier(useStackDecor(), 'full', useReducedMotion());
  if (!pictures.settled) return null;
  const moving = tier === 'full' || tier === 'no-close';
  const floating = (floats?: boolean) => (moving && floats ? ' hub-art--floating' : '');
  const { face } = art;
  const hero = (front: boolean) =>
    art.hero
      .filter((piece) => !!piece.front === front)
      .map((piece) => <div key={piece.pic} className={`hub-art${piece.tile ? ' hub-art--down' : ''}${floating(piece.floats)}`} style={spot(pictures, piece.pic, piece.at)} />);
  const ground = (pieces: readonly GroundPiece[]) =>
    pieces.map((piece, i) => (
      <div
        key={i}
        className={`hub-art hub-art--ground${piece.fill ? ' hub-art--fill' : ''}`}
        style={{ ...spot(pictures, piece.pic, piece.tall, piece.wide), backgroundColor: piece.fill && `var(${piece.fill})` }}
      />
    ));
  return (
    <div className="hub__scene" aria-hidden="true">
      {art.sky.map((piece, i) => (
        <div key={i} className={`hub-art hub-art--sky${piece.tile ? ' hub-art--across' : ''}`} style={{ ...spot(pictures, piece.pic, piece.tall, piece.wide), opacity: piece.opacity }} />
      ))}
      {art.horizon && ground(art.horizon)}
      <div className="hub__hero">
        {art.hero.length > 0 &&
          !art.ladder &&
          STEP_SPOTS.slice(0, Math.max(0, step)).map((at, i) => (
            <div key={i} className="hub-art hub__step" style={spot(pictures, 'redwood/step-read', at.tall, at.wide)}>
              {step - i}
            </div>
          ))}
        {hero(false)}
        {art.ladder && <Ladder read={steps ? step / steps : 0} />}
        {face && (
          <div className={`hub-art hub__hero-face${floating(face.floats)}`} style={spot(pictures, undefined, [face.x - face.size / 2, face.y - face.size / 2, face.size])}>
            {avatar}
          </div>
        )}
        {hero(true)}
      </div>
      {ground(art.ground)}
      <div className="hub__column">
        <div className="hub__squirrel" style={{ backgroundImage: pictures.background('redwood/squirrel') }} />
      </div>
    </div>
  );
}

/** The mock-up's ladder, leaning on the moon: the share of it they've climbed is gold. */
function Ladder({ read }: { read: number }) {
  const rungs = Array.from({ length: RUNGS }, (_, i) => ({ x: 61.5 + i * 17.56, y: 434 - i * 30, gold: i < Math.round(read * RUNGS) }));
  return (
    <svg className="hub__ladder" viewBox="0 0 390 480">
      <path className="hub__ladder-shade" d="M51 452L209 182M81 452L239 182" />
      <path className="hub__ladder-rail" d="M49.5 450.5L207.5 180.5M79.5 450.5L237.5 180.5" />
      {rungs.map(({ x, y, gold }) => (
        <path key={y} className={gold ? 'hub__rung hub__rung--read' : 'hub__rung'} d={`M${x} ${y}h30`} />
      ))}
    </svg>
  );
}
