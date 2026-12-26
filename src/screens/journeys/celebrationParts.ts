import { useEffect, useRef } from 'react';
import type { ResolvedJourney } from '../../journeys/resolve';
import type { Decor } from '../../staircase/drawBudget';
import { readStackDecor } from '../../staircase/decorSetting';
import { strings } from '../../strings';
import { confettiBurst, prefersReducedMotion } from '../../ui/confetti';

/** What the celebrations share (CelebrationHost.tsx, FinishCelebration.tsx, MedalCard.tsx). */

const BURSTS = 6;
const BURST_EVERY_MS = 450;

export const celebrationTitle = (journey: ResolvedJourney | undefined): string => (journey?.direction === 'down' ? strings.journey.celebrateDown : strings.journey.celebrateUp);

/** Fires one burst somewhere in the upper part of the view. */
const fire = () => confettiBurst({ x: window.innerWidth * (0.15 + Math.random() * 0.7), y: window.innerHeight * (0.15 + Math.random() * 0.45) }, { size: 'big' });

/** Confetti while `on`, BURSTS in all: turned off part-way (the tab hidden), the rest follow when it's back on. */
export function useConfetti(on: boolean): void {
  const fired = useRef(0);
  useEffect(() => {
    if (!on) return;
    const next = () => {
      fire();
      fired.current += 1;
    };
    if (fired.current === 0) next();
    const timer = setInterval(() => {
      if (fired.current < BURSTS) next();
      else clearInterval(timer);
    }, BURST_EVERY_MS);
    return () => clearInterval(timer);
  }, [on]);
}

/** The paper scenes' level for each Sky decoration setting (paperScene.tierCeiling, which the startup bundle doesn't have). */
const LEVELS = { full: 'full', reduced: 'no-ambient', none: 'still' } as const satisfies Record<Decor, string>;
export const finishLevel = (): (typeof LEVELS)[Decor] => (prefersReducedMotion() ? 'still' : LEVELS[readStackDecor()]);
