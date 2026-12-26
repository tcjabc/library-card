import { minDecor, type Decor } from '../staircase/drawBudget';

/**
 * The journey finale (1.27.0, pure, unit-tested; docs/journeys.md, "Finale"): before the
 * celebration's confetti, the finished journey's scene glides the last stretch to its finish end.
 * Then the celebration ("party") shows on a journey-colour card over the scene. Keyed by the
 * journey's theme through the resolver, so custom journeys get it for free. This part is in the
 * startup bundle (a celebration can show on any screen); the glide itself is in finaleGlide.ts,
 * with the finale's lazy chunk.
 *
 * - The celebration starts in `waiting` (the scene's art loading, or the tab hidden), plays the
 *   finale, then goes to `party`. With no scene (or no art in time) it goes straight to `party`,
 *   which is the celebration as before 1.27.0.
 * - Skipping (a tap, Enter, Space, Escape, Back), the tab being hidden, or slow frames that would
 *   take the scene down to None all go to `party`, with the scene in its finished state. Nothing
 *   here ever finishes the celebration: only its "Next" (or Escape on the card) does, and only that
 *   marks the journey celebrated on this device (journeys/celebration.ts). A reload replays it.
 */

/** How the finale shows: the glide, a still finished picture, or nothing (straight to the party). */
export type FinaleMode = 'glide' | 'still' | 'skip';

export interface FinalePlan {
  mode: FinaleMode;
  /** The scene's motion level for the finale (Sky decoration, or None with reduced motion). */
  level: Decor;
  /** Ambient loops while the finale plays (Full only; they stop when the party starts). */
  loops: boolean;
  /** How long after the finale starts the party begins (ms). */
  partyAtMs: number;
  /** Whether the party throws confetti (never with the system's reduced motion, as before). */
  confetti: boolean;
}

/** The glide from the last stretch to the finish end (ms): the journey screen's settle. */
export const FINALE_GLIDE_MS = 1200;
/** When the theme's flourish starts (ms; --finale-flourish-start, 1.29.0): near the end of the glide. */
export const FINALE_FLOURISH_START_MS = 900;
/** When the party starts after a glide (ms). */
export const FINALE_PARTY_AT_MS = 2400;
/** How long the still finished picture shows first at Sky decoration None (ms). */
export const FINALE_STILL_MS = 1500;
/** How long the finale waits for its scene's art once the tab is visible (ms); then no finale. */
export const FINALE_ART_WAIT_MS = 800;
/** "Next" ignores taps (and Escape) this long after the card appears (ms): the tap-through guard. */
export const FINALE_NEXT_GUARD_MS = 500;

export interface FinaleInput {
  /** The journey has a scene (every resolved journey does: its theme's). */
  hasScene: boolean;
  /** The device's Sky decoration setting. */
  decor: Decor;
  /** The system's reduced motion. */
  reducedMotion: boolean;
  /** A cap on the motion level (a slow device), Full when there's none. */
  cap?: Decor;
}

/**
 * The finale for a journey on this device: Full = the glide with ambient loops; Reduced = the
 * glide, no loops; None = the still finished picture for FINALE_STILL_MS; the system's reduced
 * motion = the still finished picture with the celebration at once and no confetti; no scene =
 * straight to the celebration.
 */
export function finalePlan({ hasScene, decor, reducedMotion, cap = 'full' }: FinaleInput): FinalePlan {
  // sceneBudget.sceneLevel's rule (written here so the startup bundle needs no scene code).
  const level: Decor = reducedMotion ? 'none' : minDecor(decor, cap);
  const confetti = !reducedMotion;
  if (!hasScene) return { mode: 'skip', level, loops: false, partyAtMs: 0, confetti };
  if (reducedMotion) return { mode: 'still', level, loops: false, partyAtMs: 0, confetti };
  if (level === 'none') return { mode: 'still', level, loops: false, partyAtMs: FINALE_STILL_MS, confetti };
  return { mode: 'glide', level, loops: level === 'full', partyAtMs: FINALE_PARTY_AT_MS, confetti };
}

/** Where the celebration is: the scene loading or the tab hidden, the finale playing, or the card. */
export type FinalePhase = 'waiting' | 'playing' | 'party';

export interface FinaleState {
  phase: FinalePhase;
  /** Whether the scene shows (behind the card in the party, in its finished state). */
  scene: boolean;
}

/**
 * What moves the celebration on:
 * - `start`: the art is ready and the tab is visible (the finale plays; a still one with no wait
 *   goes straight to the party over the still picture);
 * - `art-timeout`: the art wasn't ready in FINALE_ART_WAIT_MS, or there is none (no finale, no scene);
 * - `skip`: a tap, Enter, Space, Escape or Back;
 * - `hidden`: the tab was hidden while the finale played;
 * - `slow`: slow frames would take the scene to None;
 * - `end`: the finale's time is up.
 */
export type FinaleEvent = 'start' | 'art-timeout' | 'skip' | 'hidden' | 'slow' | 'end';

/** The state a plan starts in: waiting for the scene, or (no scene) the party at once. */
export function initialFinale(plan: FinalePlan): FinaleState {
  return plan.mode === 'skip' ? { phase: 'party', scene: false } : { phase: 'waiting', scene: true };
}

/**
 * The next state. Every way out of the finale leads to the party, never past it: finishing the
 * celebration (and marking it celebrated) is only ever "Next" on the card.
 */
export function finaleStep(state: FinaleState, event: FinaleEvent, plan: FinalePlan): FinaleState {
  if (state.phase === 'party') return state;
  if (state.phase === 'waiting') {
    if (event === 'start') return plan.partyAtMs > 0 ? { phase: 'playing', scene: true } : { phase: 'party', scene: true };
    // A skip before the art is there, or the art too late: today's celebration, without the scene.
    if (event === 'art-timeout' || event === 'skip') return { phase: 'party', scene: false };
    return state;
  }
  return event === 'start' || event === 'art-timeout' ? state : { phase: 'party', scene: true };
}

/** Whether "Next" (or Escape on the card) may finish the celebration yet: the tap-through guard. */
export function canFinish(now: number, partyAt: number | null): boolean {
  return partyAt !== null && now - partyAt >= FINALE_NEXT_GUARD_MS;
}

/** What slow frames during the finale do at a new cap: Reduced drops the loops; None ends the finale (never a freeze). */
export function finaleAfterSlow(cap: Decor): 'loops-off' | 'end' | 'keep' {
  if (cap === 'none') return 'end';
  if (cap === 'reduced') return 'loops-off';
  return 'keep';
}

/* The finish of a journey in cut paper (1.55.0) ------------------------------- */

/**
 * A paper journey's finish (docs/journeys.md, "The finish"): the pan up the whole journey, its payoff,
 * the zoom-out, "Well Done" in stars, then the same medal card as every celebration. Without motion
 * (reduced motion, Sky decoration None, or frames too slow for any moving level) it's two still
 * pictures, each with a Next button: the finish, then the zoomed-out view with the words.
 *
 * The first time a finish plays on a device it can't be skipped (finishRecord.ts): `skip` does
 * nothing. Leaving (Back, Escape) isn't an event here: it closes the celebration, unseen.
 */
export type MovingPhase = 'pan' | 'payoff' | 'zoom' | 'stars';
export type StillPhase = 'still-finish' | 'still-stars';
export type FinishPhase = 'waiting' | MovingPhase | StillPhase | 'party';

/** The pan's time at the shortest and the longest journey (ms), and those journeys' books. */
const PAN = { short: 3000, long: 6000, from: 5, to: 30 } as const;
export function panMs(steps: number): number {
  const share = Math.min(1, Math.max(0, (steps - PAN.from) / (PAN.to - PAN.from)));
  return Math.round(PAN.short + share * (PAN.long - PAN.short));
}
export const PAYOFF_MS = 2000;
export const ZOOM_OUT_MS = 1500;
export const STARS_MS = 2500;
/** The scene fades in and stands still this long before the pan, so its first drawing is over (ms). */
export const FINISH_SETTLE_MS = 600;
/** How long a paper journey's pictures may take once the page is visible (ms); then the plain celebration. */
export const FINISH_ART_WAIT_MS = 5000;

/** How long each moving phase lasts (ms). */
export const finishTimes = (steps: number): Record<MovingPhase, number> => ({
  pan: FINISH_SETTLE_MS + panMs(steps),
  payoff: PAYOFF_MS,
  zoom: ZOOM_OUT_MS,
  stars: STARS_MS,
});

export interface FinishState {
  phase: FinishPhase;
  /** Whether the scene shows (behind the card too). */
  scene: boolean;
}

export const FINISH_START: FinishState = { phase: 'waiting', scene: true };

/**
 * - `start`: the pictures are there and the page is visible;
 * - `art-timeout`: they weren't in FINISH_ART_WAIT_MS, or can't be had;
 * - `end`: a moving phase's time is up; `next`: the Next button on a still picture;
 * - `slow`: slow frames took the scene to its lowest level;
 * - `skip`: a tap, Enter or Space.
 */
export type FinishEvent = 'start' | 'art-timeout' | 'end' | 'next' | 'slow' | 'skip';

const AFTER: Record<MovingPhase, FinishPhase> = { pan: 'payoff', payoff: 'zoom', zoom: 'stars', stars: 'party' };
export const isMoving = (phase: FinishPhase): phase is MovingPhase => phase in AFTER;
export const isStill = (phase: FinishPhase): phase is StillPhase => phase === 'still-finish' || phase === 'still-stars';

export function finishStep(state: FinishState, event: FinishEvent, { moves, canSkip }: { moves: boolean; canSkip: boolean }): FinishState {
  const { phase } = state;
  if (phase === 'party') return state;
  if (event === 'skip') return canSkip ? { phase: 'party', scene: phase !== 'waiting' } : state;
  if (phase === 'waiting') {
    if (event === 'start') return { phase: moves ? 'pan' : 'still-finish', scene: true };
    return event === 'art-timeout' ? { phase: 'party', scene: false } : state;
  }
  if (isMoving(phase)) {
    if (event === 'end') return { phase: AFTER[phase], scene: true };
    // Never straight to the medal: the still picture of what was playing, then the rest.
    if (event === 'slow') return { phase: phase === 'pan' || phase === 'payoff' ? 'still-finish' : 'still-stars', scene: true };
    return state;
  }
  return event === 'next' ? { phase: phase === 'still-finish' ? 'still-stars' : 'party', scene: true } : state;
}
