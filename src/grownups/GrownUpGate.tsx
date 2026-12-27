import { lazy, Suspense, type ReactNode } from 'react';
import { navigate } from '../router';
import { strings } from '../strings';
import { GrownUpAsk } from './GrownUpAsk';
import { openGrownUps } from './session';
import { useGrownUpSession } from './useGrownUpSession';

const ThisDevice = lazy(() => import('./ThisDeviceAlone'));

/** Wraps a grown-up screen: asks for the household PIN until a grown-up session is unlocked. */
export function GrownUpGate({ children }: { children: ReactNode }) {
  const { unlocked } = useGrownUpSession();
  if (unlocked) return <>{children}</>;
  return (
    // The heading is the pad's own, so in the landscape band it sits with the question, beside the keys.
    <main className="page page--kid gate-page">
      <GrownUpAsk
        entry
        title={strings.gate.title}
        cancelLabel={strings.gate.cancel}
        // No database, so no PIN to check and nothing to protect: only what this device knows about its storage.
        whenBroken={
          <Suspense fallback={null}>
            <ThisDevice />
          </Suspense>
        }
        onPass={openGrownUps}
        onCancel={() => navigate('/')}
      />
    </main>
  );
}
