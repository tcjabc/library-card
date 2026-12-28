import { useEffect, useState } from 'react';

type Parts = typeof import('./journeys/paper/PaperHome');

/**
 * The picture behind a child's home, in a chunk of its own; null until it's here, and for good when it
 * can't be had (offline on a first visit): home is all there without it, on a plain sky and grass.
 */
export function useHomeScene(): Parts | null {
  const [parts, setParts] = useState<Parts | null>(null);
  useEffect(() => {
    let gone = false;
    import('./journeys/paper/PaperHome').then(
      (m) => {
        if (!gone) setParts(m);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, []);
  return parts;
}
