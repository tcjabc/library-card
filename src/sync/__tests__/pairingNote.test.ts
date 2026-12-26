import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOUSEHOLD_ID } from '../../data/DataStore';
import { createSyncStore } from '../../data/sync/adapter';
import type { SyncDataStore } from '../../data/sync/types';
import { readStorageStatus } from '../../lib/persist';
import { createPairingNote, leave, PAIRING_NOTE_KEY, parsePairingNote, reconcile, wentMissing, type PairingFacts, type PairingNote } from '../pairingNote';
import { createSyncService, type SyncService } from '../service';
import { fakeEnv, fakeRelay, fakeTimers, RELAY } from './fakes';

// The pairing note (1.53.0): telling lost storage from a deliberate leave. Test households only.

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const HOUR = 3_600_000;
const at = (hours: number) => new Date(T0 + hours * HOUR).toISOString();
const PAIRED: PairingNote = { paired: true, pairedAt: at(0), lastSynced: at(1), lost: null };
const EMPTY: PairingFacts = { hasKey: false, enabledAt: null, deletedAt: null, wasPairedAt: null, lastSynced: null, hasData: false };

function fakeStorage() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('reconcile and leave (pure)', () => {
  it('a new device, never paired, gets no note', () => {
    expect(reconcile(null, EMPTY, at(5))).toBeNull();
    expect(leave(null, 'reset', at(5))).toBeNull();
  });

  it('a device paired before the note existed gets one from the database', () => {
    expect(reconcile(null, { ...EMPTY, hasKey: true, enabledAt: at(0), lastSynced: at(1) }, at(5))).toEqual(PAIRED);
  });

  it('paired, but the database is empty: storage missing; with data left: key missing', () => {
    const gone = reconcile(PAIRED, EMPTY, at(5))!;
    expect(gone).toEqual({ ...PAIRED, paired: false, lost: { at: at(5), reason: 'storageMissing' } });
    expect(wentMissing(gone)).toBe(true);
    expect(reconcile(gone, EMPTY, at(9))).toBe(gone); // the first time it was noticed stays
    expect(reconcile(PAIRED, { ...EMPTY, hasData: true }, at(5))!.lost!.reason).toBe('keyMissing');
  });

  it("a turn-off the note missed is known from the database's flag, unless it was before this pairing", () => {
    expect(reconcile(PAIRED, { ...EMPTY, wasPairedAt: at(2) }, at(5))!.lost).toEqual({ at: at(2), reason: 'turnedOff' });
    expect(reconcile(PAIRED, { ...EMPTY, wasPairedAt: at(-2) }, at(5))!.lost!.reason).toBe('storageMissing');
  });

  it('joining again is paired and keeps when and why it was last lost; a leave that failed is dropped', () => {
    const lost = reconcile(PAIRED, EMPTY, at(5));
    expect(reconcile(lost, { ...EMPTY, hasKey: true, enabledAt: at(6) }, at(6))).toMatchObject({ paired: true, pairedAt: at(6), lost: { reason: 'storageMissing' } });
    const leaving = leave(PAIRED, 'turnedOff', at(3));
    expect(reconcile(leaving, { ...EMPTY, hasKey: true, enabledAt: at(0) }, at(3))).toMatchObject({ paired: true, lost: null });
  });

  it('a reset settles an earlier loss; other leaves keep the first reason', () => {
    const lost = reconcile(PAIRED, EMPTY, at(5));
    expect(leave(lost, 'reset', at(6))!.lost).toEqual({ at: at(6), reason: 'reset' });
    const off = leave(PAIRED, 'turnedOff', at(2));
    expect(leave(off, 'reset', at(6))).toBe(off);
    for (const reason of ['turnedOff', 'reset', 'deleted'] as const) expect(wentMissing(leave(PAIRED, reason, at(2)))).toBe(false);
  });
});

describe('the stored note', () => {
  it('damaged or foreign text is no note; bad fields are dropped', () => {
    for (const text of [null, '', '{', '[]', '"x"', '{"paired":1}']) expect(parsePairingNote(text)).toBeNull();
    expect(parsePairingNote('{"paired":false,"pairedAt":"soon","lost":{"at":"2026-12-01","reason":"aliens"}}')).toEqual({ paired: false, pairedAt: null, lastSynced: null, lost: null });
  });

  it('blocked localStorage is ignored', async () => {
    const note = createPairingNote(() => {
      throw new Error('blocked');
    });
    await note.reconcile(async () => ({ ...EMPTY, hasKey: true }));
    note.recordLeft('reset');
    expect(note.read()).toBeNull();
  });

  it('a change made while the database was being read wins', async () => {
    const storage = fakeStorage();
    const note = createPairingNote(() => storage);
    storage.setItem(PAIRING_NOTE_KEY, JSON.stringify(PAIRED));
    await note.reconcile(async () => {
      note.recordLeft('turnedOff', T0 + HOUR);
      return EMPTY;
    });
    expect(note.read()!.lost!.reason).toBe('turnedOff');
  });
});

describe('with the sync service', () => {
  const stores: SyncDataStore[] = [];
  const services: SyncService[] = [];
  let count = 0;
  afterEach(async () => {
    for (const s of services.splice(0)) await s.dispose();
    for (const s of stores.splice(0)) await s.close();
  });

  const clock = { now: T0 };
  async function device(name = `note-${++count}`) {
    const store = await createSyncStore(name, { now: () => clock.now });
    stores.push(store);
    return store;
  }
  async function open(store: SyncDataStore, storage: ReturnType<typeof fakeStorage>, relay = fakeRelay()) {
    const note = createPairingNote(() => storage);
    const sync = await createSyncService({
      store, note, relayUrl: RELAY, transport: relay.transport, env: fakeEnv(), timers: fakeTimers(), random: () => 0.5,
      now: () => clock.now, locks: null, channel: null, log: { warn: () => {}, error: () => {} },
    });
    services.push(sync);
    await sync.idle();
    return { sync, note };
  }

  it('starting writes a note without the key, words or room id, and syncing keeps it fresh', async () => {
    const storage = fakeStorage();
    const store = await device();
    const { sync, note } = await open(store, storage);
    expect(storage.data.size).toBe(0);
    const { words } = await sync.start();
    await sync.idle();
    expect(note.read()).toMatchObject({ paired: true, lastSynced: at(0), lost: null });
    const config = (await store.getConfig())!;
    const text = storage.getItem(PAIRING_NOTE_KEY)!;
    for (const secret of [config.householdKey, config.roomId, words, ...words.split(' ').map((w) => `"${w}"`)]) expect(text).not.toContain(secret);
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['lastSynced', 'lost', 'paired', 'pairedAt']);
  });

  it('the note survives but the database is new: storage missing, then joining again pairs it', async () => {
    const storage = fakeStorage();
    const relay = fakeRelay();
    const { sync } = await open(await device(), storage, relay);
    const { words } = await sync.start();
    await sync.idle();
    await sync.dispose();

    clock.now += HOUR;
    const again = await open(await device(), storage, relay);
    expect(again.sync.getStatus().state).toBe('off');
    expect(again.note.read()!.lost!.reason).toBe('storageMissing');
    expect(wentMissing(again.note.read())).toBe(true);

    clock.now += HOUR;
    await again.sync.join(words, 'replace');
    await again.sync.idle();
    expect(again.note.read()).toMatchObject({ paired: true, pairedAt: new Date(clock.now).toISOString(), lost: { reason: 'storageMissing' } });
    expect(wentMissing(again.note.read())).toBe(false);
  });

  it('turning off, resetting and deleting never look like lost storage, now or after a restart', async () => {
    for (const way of ['turnedOff', 'reset', 'deleted'] as const) {
      const storage = fakeStorage();
      const store = await device();
      await store.getCurrentHousehold();
      await store.createLibrary({ household_id: HOUSEHOLD_ID, name: 'Test Library' });
      const relay = fakeRelay();
      const { sync, note } = await open(store, storage, relay);
      await sync.start();
      await sync.idle();
      clock.now += HOUR;
      if (way === 'deleted') await sync.deleteHousehold();
      else await sync.stop(way === 'turnedOff');
      await sync.idle();
      expect(note.read()).toMatchObject({ paired: false, lost: { reason: way } });
      await sync.dispose();
      expect((await open(store, storage, relay)).note.read()!.lost!.reason).toBe(way);
      // Even if the storage is lost afterwards: it wasn't paired then.
      expect((await open(await device(), storage, relay)).note.read()!.lost!.reason).toBe(way);
    }
  });

  it('closed halfway through turning off (key gone, nothing else written): still a turn-off', async () => {
    const storage = fakeStorage();
    const store = await device();
    const { sync, note } = await open(store, storage);
    await sync.start();
    await sync.idle();
    clock.now += HOUR;
    const seen: (string | undefined)[] = [];
    const setConfig = store.setConfig.bind(store);
    vi.spyOn(store, 'setConfig').mockImplementation(async (patch) => {
      if (patch.householdKey === '') seen.push(note.read()?.lost?.reason);
      return setConfig(patch);
    });
    await sync.stop(true);
    expect(seen).toEqual(['turnedOff']); // before the key went
  });

  it('a turn-off that fails leaves the note paired', async () => {
    const storage = fakeStorage();
    const store = await device();
    const { sync, note } = await open(store, storage);
    await sync.start();
    await sync.idle();
    clock.now += HOUR;
    vi.spyOn(store, 'setConfig').mockRejectedValueOnce(new Error('disk'));
    await expect(sync.stop(true)).rejects.toThrow('disk');
    expect(note.read()).toMatchObject({ paired: true, lost: null });
  });
});

describe('readStorageStatus', () => {
  it('says protected, unprotected or unknown, and never throws', async () => {
    const storage = (persisted: () => Promise<boolean>, usage?: number) => ({ persisted, estimate: async () => ({ usage }) }) as unknown as StorageManager;
    expect(await readStorageStatus(storage(async () => true, 5))).toEqual({ protection: 'protected', usage: 5 });
    expect(await readStorageStatus(storage(async () => false))).toEqual({ protection: 'unprotected', usage: null });
    expect(await readStorageStatus(storage(async () => Promise.reject(new Error('no'))))).toEqual({ protection: 'unknown', usage: null });
    expect(await readStorageStatus({} as StorageManager)).toEqual({ protection: 'unknown', usage: null });
  });
});
