import type { Ref } from 'react';
import { strings } from '../../../strings';

/** The journey screen's one big button (docs/journeys.md, "Saved hops"): one tap, one step. `waiting` is the count in words. */
export function HopButton({ hops, waiting, onHop, ref }: { hops: number; waiting: string; onHop: () => void; ref?: Ref<HTMLButtonElement> }) {
  const t = strings.journey;
  return (
    <button ref={ref} type="button" className="paper-hop paper-tag paper-tag--scan" onClick={onHop} aria-label={`${t.hop} ${waiting}`}>
      <span aria-hidden="true">{t.hop}</span>
      <span className="paper-hop__count paper-disc" aria-hidden="true">
        {hops}
      </span>
    </button>
  );
}
