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
