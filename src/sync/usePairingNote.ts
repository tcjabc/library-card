import { useSyncExternalStore } from 'react';
import { pairingNote, type PairingNote } from './pairingNote';

/** This device's pairing note, live. Works whether or not sync has loaded. */
export const usePairingNote = (): PairingNote | null => useSyncExternalStore(pairingNote.subscribe, pairingNote.read);
