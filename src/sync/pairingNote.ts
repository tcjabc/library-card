/**
 * The pairing note (1.53.0): a small record in localStorage, apart from the database, of whether
 * this device is in a synced household and when and why it last left one. The household key and the
 * books share one IndexedDB database, so if the browser clears that, nothing in it can say what
 * happened. When the note survives, Settings can: "its storage was missing at start", with "Join
 * again" offered first.
 *
 * It holds dates and a reason only: never the key, the words, the room id, a name or a book. A
 * browser that clears localStorage too leaves no note, and the device simply looks new.
 *
 * The sync service keeps it (reconcilePairingNote and recordLeft); screens read it (usePairingNote).
 * A deliberate leave is written BEFORE the key is forgotten, so being closed halfway never looks
 * like lost storage; if the leave then fails, reconciling with the database puts it right.
 */

/** "library-card:" like every key of ours, but "Reset this device" keeps it (SettingsTab). */
export const PAIRING_NOTE_KEY = 'library-card:pairing-note';

/**
 * turnedOff, reset, deleted (the household, from any device): someone chose it.
 * storageMissing: the key was gone at start, and so was everything else.
 * keyMissing: the key was gone at start but the device still had data (not expected; worth knowing).
 */
export type LostReason = 'turnedOff' | 'reset' | 'deleted' | 'storageMissing' | 'keyMissing';
const REASONS: readonly LostReason[] = ['turnedOff', 'reset', 'deleted', 'storageMissing', 'keyMissing'];

export interface PairingNote {
  paired: boolean;
  /** When this device last joined or started a household (ISO), if known. */
  pairedAt: string | null;
  /** The last finished sync the note heard of (ISO), or null. */
  lastSynced: string | null;
  /** The last time pairing was lost; kept after joining again. For the "missing" reasons, when it was noticed. */
  lost: { at: string; reason: LostReason } | null;
}

/** What the database says now. */
export interface PairingFacts {
  /** The device has a household key. */
  hasKey: boolean;
  /** When that household was started or joined here. */
  enabledAt: string | null;
  deletedAt: string | null;
  /** When sync was last turned off here (the database's own flag). */
  wasPairedAt: string | null;
  lastSynced: string | null;
  /** Anything of the household's (readers, books…) is on this device. */
  hasData: boolean;
}

type NoteStorage = Pick<Storage, 'getItem' | 'setItem'>;

const isDate = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
const dateOrNull = (v: unknown): string | null => (isDate(v) ? v : null);

/** The note in a stored text; null for none, or one that isn't ours or is damaged. */
export function parsePairingNote(text: string | null): PairingNote | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text) as Partial<PairingNote> | null;
    if (!v || typeof v !== 'object' || typeof v.paired !== 'boolean') return null;
    const lost = v.lost && isDate(v.lost.at) && REASONS.includes(v.lost.reason) ? { at: v.lost.at, reason: v.lost.reason } : null;
    return { paired: v.paired, pairedAt: dateOrNull(v.pairedAt), lastSynced: dateOrNull(v.lastSynced), lost };
  } catch {
    return null;
  }
}

/** The household went missing without anyone choosing it: "Join again" comes first. */
export const wentMissing = (note: PairingNote | null): boolean =>
  !!note && !note.paired && (note.lost?.reason === 'storageMissing' || note.lost?.reason === 'keyMissing');

/** The note after comparing it with the database (at start, and after every sync action). Pure. */
export function reconcile(note: PairingNote | null, facts: PairingFacts, now: string): PairingNote | null {
  const lastSynced = facts.lastSynced ?? note?.lastSynced ?? null;
  if (facts.deletedAt) {
    if (note && !note.paired && note.lost?.reason === 'deleted') return note;
    return { paired: false, pairedAt: note?.pairedAt ?? dateOrNull(facts.enabledAt), lastSynced, lost: { at: facts.deletedAt, reason: 'deleted' } };
  }
  if (facts.hasKey) {
    const pairedAt = dateOrNull(facts.enabledAt) ?? note?.pairedAt ?? now;
    // Still in the household it was in before a noted leave: that leave failed, so it isn't history.
    const failed = note && !note.paired && note.lost && Date.parse(pairedAt) < Date.parse(note.lost.at);
    return { paired: true, pairedAt, lastSynced, lost: failed ? null : (note?.lost ?? null) };
  }
  if (!note?.paired) return note;
  // The note says paired and the key is gone. The database's own flag knows of a turn-off the note
  // missed (an older version of the app in another tab, or localStorage that couldn't be written).
  if (facts.wasPairedAt && (!note.pairedAt || Date.parse(facts.wasPairedAt) >= Date.parse(note.pairedAt))) {
    return { ...note, paired: false, lost: { at: facts.wasPairedAt, reason: 'turnedOff' } };
  }
  return { ...note, paired: false, lost: { at: now, reason: facts.hasData ? 'keyMissing' : 'storageMissing' } };
}

/** The note after someone leaves on purpose. A reset also settles an earlier loss. Pure. */
export function leave(note: PairingNote | null, reason: LostReason, now: string): PairingNote | null {
  if (!note) return null;
  if (note.paired || (reason === 'reset' && wentMissing(note))) return { ...note, paired: false, lost: { at: now, reason } };
  return note;
}

export interface PairingNoteStore {
  read(): PairingNote | null;
  /** Compare with the database. `facts` is asked only after the note is read, so a join or leave meanwhile isn't mistaken for a loss. */
  reconcile(facts: () => Promise<PairingFacts>, now?: number): Promise<void>;
  recordLeft(reason: LostReason, now?: number): void;
  recordSynced(at: string): void;
  subscribe(listener: () => void): () => void;
}

/** `storage` is asked for each time: reading `localStorage` throws where the browser blocks it. */
export function createPairingNote(storage: () => NoteStorage | undefined = () => globalThis.localStorage): PairingNoteStore {
  const listeners = new Set<() => void>();
  // The same object for the same text, as useSyncExternalStore needs.
  let seen: { text: string | null; note: PairingNote | null } = { text: null, note: null };

  const text = (): string | null => {
    try {
      return storage()?.getItem(PAIRING_NOTE_KEY) ?? null;
    } catch {
      return null;
    }
  };
  const read = () => {
    const now = text();
    if (now !== seen.text) seen = { text: now, note: parsePairingNote(now) };
    return seen.note;
  };
  const write = (note: PairingNote | null) => {
    if (!note) return;
    const next = JSON.stringify(note);
    if (next === text()) return;
    try {
      storage()?.setItem(PAIRING_NOTE_KEY, next);
    } catch {
      return; // blocked or full: the note is only a help
    }
    listeners.forEach((listener) => listener());
  };

  return {
    read,
    async reconcile(facts, now = Date.now()) {
      const before = text();
      const note = read();
      const found = await facts();
      if (text() !== before) return; // changed meanwhile (another tab): that one knows better
      write(reconcile(note, found, new Date(now).toISOString()));
    },
    recordLeft: (reason, now = Date.now()) => write(leave(read(), reason, new Date(now).toISOString())),
    recordSynced(at) {
      const note = read();
      if (note?.paired && note.lastSynced !== at) write({ ...note, lastSynced: at });
    },
    subscribe(listener) {
      listeners.add(listener);
      // Other tabs' changes.
      const onStorage = (event: StorageEvent) => {
        if (event.key === PAIRING_NOTE_KEY || event.key === null) listener();
      };
      if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(listener);
        if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
      };
    },
  };
}

/** The app's one note. */
export const pairingNote = createPairingNote();
