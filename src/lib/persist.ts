/**
 * Asks the browser to keep this site's storage (books, readers, cover photos)
 * even when the device is short of space. Browsers may say no or ask the
 * user; either way nothing is shown to kids and nothing else changes.
 */
export async function requestPersistentStorage(storage: StorageManager | undefined = globalThis.navigator?.storage): Promise<boolean> {
  try {
    if (!storage?.persist) return false;
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

export interface StorageStatus {
  /** unknown: the browser has no way to ask, or wouldn't say. */
  protection: 'protected' | 'unprotected' | 'unknown';
  /** Bytes used by this origin as the browser counts them (it may pad cached covers), or null. */
  usage: number | null;
}

/** Whether the browser keeps this site's storage when space runs low, and how much is used. Asks for nothing. */
export async function readStorageStatus(storage: StorageManager | undefined = globalThis.navigator?.storage): Promise<StorageStatus> {
  const [persisted, usage] = await Promise.all([
    Promise.resolve()
      .then(() => storage?.persisted?.())
      .catch(() => undefined),
    Promise.resolve()
      .then(() => storage?.estimate?.())
      .then((estimate) => estimate?.usage ?? null)
      .catch(() => null),
  ]);
  return { protection: persisted === undefined ? 'unknown' : persisted ? 'protected' : 'unprotected', usage };
}
