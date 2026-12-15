import type { ReactNode } from 'react';
import { navigate } from '../router';
import { strings } from '../strings';
import { ParentGate } from './ParentGate';
import { useGrownUpSession } from './useGrownUpSession';

/** Wraps a grown-up screen: shows the gate until a grown-up session is unlocked. */
export function GrownUpGate({ children }: { children: ReactNode }) {
  const { unlocked, unlock } = useGrownUpSession();
  if (unlocked) return <>{children}</>;
  return (
    // The heading is the gate's own, so in the landscape band it sits with the question, beside the keys.
    <main className="page page--kid gate-page">
      <ParentGate title={strings.gate.title} onPass={unlock} onCancel={() => navigate('/')} />
    </main>
  );
}
