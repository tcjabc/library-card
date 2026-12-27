import type { Reader } from '../data';
import { useActiveReader } from './activeReader';
import { isGrownUpSignedIn } from './grownUpReader';

/** The grown-up reader signed in on this device, or null: a grown-up who came in by the "Grown-ups" link with only the PIN is nobody in particular. */
export function useSignedInGrownUp(): Reader | null {
  const { reader } = useActiveReader();
  return reader?.kind === 'grown_up' && isGrownUpSignedIn(reader.id) ? reader : null;
}
