import type { Reader } from '../data';
import { signInStep } from '../session/grownUpReader';
import { GrownUpAsk } from '../grownups/GrownUpAsk';
import { strings } from '../strings';

const t = strings.grownUpSignIn;

interface GrownUpSignInProps {
  reader: Reader;
  /** `pinHash` is the household's hash that matched: it opens the grown-up session too. */
  onPass: (pinHash: string) => void;
  onCancel: () => void;
}

/**
 * A grown-up reader proves they are one before their space opens: the household PIN, set first if
 * the household has none (GrownUpAsk). The same PIN opens Grown-ups for as long as they stay
 * signed in (signInGrownUpReader), unlike the check on a child's screen (GrownUpCheck), which opens
 * nothing. A child never gets here (their card is enough).
 */
export function GrownUpSignIn({ reader, onPass, onCancel }: GrownUpSignInProps) {
  if (signInStep(reader.kind, true) === 'none') return null;
  return <GrownUpAsk entry reason={t.pinReason} cancelLabel={t.cancel} onPass={onPass} onCancel={onCancel} />;
}
