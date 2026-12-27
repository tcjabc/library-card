import { createContext } from 'react';

export interface GrownUpGateRequest {
  /**
   * Runs `action` now if a grown-up session is unlocked, otherwise after the
   * household PIN. `onCancel` runs if the PIN sheet is closed instead.
   */
  requireGrownUp: (action: () => void, reason?: string, onCancel?: () => void) => void;
}

export const GrownUpContext = createContext<GrownUpGateRequest>({
  requireGrownUp: () => console.warn('[grown-ups] No <GrownUpProvider> mounted.'),
});
