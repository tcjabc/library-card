import { useEffect, useState } from 'react';
import type { JourneyId } from '../journeys/journeys';
import type { PaperArt } from './journeys/paper/pictures';

export interface HomeScene {
  theme: JourneyId;
  art: PaperArt;
  parts: typeof import('./journeys/paper/PaperHome');
}

/** The scene behind a child who isn't on a journey. */
export const HOME_THEME: JourneyId = 'redwood_tree';

/**
 * The paper scene for a child's home, in chunks of its own; null until it's here, and for good when it
 * can't be had (offline on a first visit): home is all there without it, on plain paper.
 */
export function useHomeScene(theme: JourneyId | null): HomeScene | null {
  const [scene, setScene] = useState<HomeScene | null>(null);
  useEffect(() => {
    if (!theme) return;
    let gone = false;
    Promise.all([import('./journeys/paper/loadPaper').then((m) => m.loadPaper(theme)), import('./journeys/paper/PaperHome')]).then(
      ([art, parts]) => {
        if (!gone) setScene({ theme, art, parts });
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [theme]);
  return scene && scene.theme === theme ? scene : null;
}
