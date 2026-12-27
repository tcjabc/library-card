import { useEffect, useRef } from 'react';
import { endGrownUpSession, useGrownUpUnlocked } from '../grownups/session';
import { useHashPath } from '../router';
import { getActiveReaderId, useActiveReader, useActiveReaderId } from './activeReader';
import { grownUpSessionAllowed, watchGrownUpReader } from './grownUpReader';

/**
 * While a grown-up reader is signed in, signs them out after 5 minutes without interaction, when
 * the page is hidden, or if the app was closed since (see watchGrownUpReader). Mount once, near
 * the app root. Children are left alone.
 *
 * It also ends the grown-up session wherever it may not stay open (grownUpSessionAllowed), and by
 * listening to that session on every screen it lets taps on a grown-up's own screens extend it.
 */
export function GrownUpReaderGuard() {
  const { reader } = useActiveReader();
  const activeId = useActiveReaderId();
  const path = useHashPath();
  const unlocked = useGrownUpUnlocked();
  // Who was signed in when this tab opened (a later change came from this tab or another).
  const openedWith = useRef(getActiveReaderId());
  const grownUpId = reader?.kind === 'grown_up' ? reader.id : null;
  useEffect(
    () => (grownUpId ? watchGrownUpReader(grownUpId, undefined, { openedWithThem: grownUpId === openedWith.current }) : undefined),
    [grownUpId],
  );
  useEffect(() => {
    if (unlocked && !grownUpSessionAllowed(path, activeId, reader)) endGrownUpSession();
  }, [unlocked, path, activeId, reader]);
  return null;
}
