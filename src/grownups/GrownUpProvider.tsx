import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { strings } from '../strings';
import { Sheet } from '../ui/Sheet';
import { GrownUpContext } from './context';
import { GrownUpAsk } from './GrownUpAsk';
import { isGrownUpUnlocked, openGrownUps, touchGrownUp } from './session';

/** Hosts the PIN sheet used by requireGrownUp() once the session has ended. Mount once, near the app root. */
export function GrownUpProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<{ action: () => void; reason?: string; onCancel?: () => void } | null>(null);

  const requireGrownUp = useCallback((action: () => void, reason?: string, onCancel?: () => void) => {
    // Check storage now rather than trusting rendered state: the session may
    // have just expired (timers pause while a phone sleeps).
    if (isGrownUpUnlocked()) {
      touchGrownUp();
      action();
      return;
    }
    setPending({ action, reason, onCancel });
  }, []);

  const value = useMemo(() => ({ requireGrownUp }), [requireGrownUp]);

  return (
    <GrownUpContext.Provider value={value}>
      {children}
      {pending && (
        <Sheet
          title={strings.gate.title}
          onClose={() => {
            pending.onCancel?.();
            setPending(null);
          }}
        >
          <GrownUpAsk
            entry
            reason={pending.reason}
            cancelLabel={strings.gate.cancel}
            onPass={(pinHash) => {
              openGrownUps(pinHash);
              const { action } = pending;
              setPending(null);
              action();
            }}
            onCancel={() => {
              pending.onCancel?.();
              setPending(null);
            }}
          />
        </Sheet>
      )}
    </GrownUpContext.Provider>
  );
}
