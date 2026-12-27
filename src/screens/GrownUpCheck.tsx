import { GrownUpAsk } from '../grownups/GrownUpAsk';
import { strings } from '../strings';

interface GrownUpCheckProps {
  /** Above the PIN pad, e.g. "Enter the household PIN to confirm this read." */
  reason: string;
  onPass: () => void;
  onCancel: () => void;
}

/**
 * "Is a grown-up here?" on a child's screen: the household PIN (the same prompt and wrong-try
 * counter as everywhere), or setting one first if the household has none. Passing only answers
 * this one question: it never opens grown-up mode or the 2-minute window for guarded Settings
 * actions.
 */
export function GrownUpCheck({ reason, onPass, onCancel }: GrownUpCheckProps) {
  return <GrownUpAsk reason={reason} cancelLabel={strings.grownUpSignIn.cancel} onPass={() => onPass()} onCancel={onCancel} />;
}
