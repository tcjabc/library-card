import type { CSSProperties, ReactNode } from 'react';
import { ink, paint, type FlourishKind } from './art';

/**
 * A soft flat cloud, about 110 × 36 at scale 1, in a cloud colour with a lighter shade underneath
 * (shared by the sky scenes). `token` picks the colour pair: `cloud` / `cloud-shade` by default,
 * e.g. `ladder-cloud` / `ladder-cloud-shade` for night clouds.
 */
export function Cloud({ x, y, scale, token = 'cloud' }: { x: number; y: number; scale: number; token?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="55" cy="30" rx="52" ry="10" style={paint(`${token}-shade`)} />
      <circle cx="30" cy="22" r="14" style={paint(token)} />
      <circle cx="54" cy="16" r="18" style={paint(token)} />
      <circle cx="80" cy="22" r="14" style={paint(token)} />
      <rect x="16" y="22" width="78" height="12" rx="6" style={paint(token)} />
    </g>
  );
}

/** A four-pointed star sparkle in a 20 × 20 box, in a token's colour (the night scenes). */
export function Sparkle({ token }: { token: string }) {
  return <path d="M10 0 Q 11.5 8.5 20 10 Q 11.5 11.5 10 20 Q 8.5 11.5 0 10 Q 8.5 8.5 10 0 Z" style={paint(token)} />;
}

/**
 * Finale flourishes (1.29.0, docs/journeys.md "Finale"): one-shot pieces drawn only when a scene is
 * drawn for the finale, each a whole `<svg>` (or box) with `scene-finale scene-finale--<kind>`,
 * animated in journeyFinale.css: transform and opacity only, the resting style is the finished
 * state, and the keyframes have only a `from`. `--i` is its order: it starts at
 * --finale-flourish-start + i × --finale-flourish-stagger.
 */
const order = (i: number) => ({ '--i': i }) as CSSProperties;

/** One flourish piece: an svg in the layer at `place`. */
export function Flourish({ kind, i = 0, place, viewBox, children }: { kind: FlourishKind; i?: number; place: CSSProperties; viewBox: string; children: ReactNode }) {
  return (
    <svg className={`scene-art scene-finale scene-finale--${kind}`} style={{ ...place, ...order(i) }} viewBox={viewBox}>
      {children}
    </svg>
  );
}

/**
 * A piece of the art that the finale lifts higher (the balloon, the rocket). Without `finale` it is
 * drawn exactly as before (`children` gets `place` and no extra class); with it, a box at `place`
 * lifts by `lift` (a length; --space-6 by default) and holds the piece (now filling it) and `extra`.
 */
export function Lifted({
  finale = false,
  place,
  lift,
  extra,
  children,
}: {
  finale?: boolean;
  place: CSSProperties;
  lift?: string;
  extra?: ReactNode;
  children: (box: { style?: CSSProperties; inner: string }) => ReactNode;
}) {
  if (!finale) return <>{children({ style: place, inner: '' })}</>;
  const style = { ...place, ...order(0), ...(lift ? { '--lift': lift } : {}) } as CSSProperties;
  return (
    <div className="scene-art scene-finale scene-finale--lift" style={style}>
      {children({ style: undefined, inner: ' scene-finale__inner' })}
      {extra}
    </div>
  );
}

/** A firework burst in a 40 × 40 box: eight rays round a bright centre, in a token's colour. */
export function Burst({ token }: { token: string }) {
  return (
    <>
      <path d="M20 2 L 20 11 M20 29 L 20 38 M2 20 L 11 20 M29 20 L 38 20 M7 7 L 13 13 M27 27 L 33 33 M33 7 L 27 13 M13 27 L 7 33" style={{ ...ink(token, 3), strokeLinecap: 'round' }} />
      <circle cx="20" cy="20" r="3.5" style={paint(token)} />
    </>
  );
}
