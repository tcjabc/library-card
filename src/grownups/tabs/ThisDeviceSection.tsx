import { useEffect, useState } from 'react';
import { isInstalledApp } from '../../lib/platform';
import { readStorageStatus, requestPersistentStorage, type StorageStatus } from '../../lib/persist';
import { fmt, strings } from '../../strings';
import { SYNC_ENABLED } from '../../sync/app';
import { usePairingNote } from '../../sync/usePairingNote';
import { formatBytes, formatTimestampDate } from '../helpers';
import { lastSyncedText } from '../sync/syncText';

const t = strings.grownups.settings.device;

/**
 * Settings > This device: whether the browser protects the app's storage, which copy of the app this
 * is, and when and why pairing was last lost. Needs neither the database nor sync, so it shows even
 * when those can't load (it reads the pairing note, sync/pairingNote.ts).
 */
export function ThisDeviceSection() {
  const note = usePairingNote();
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void readStorageStatus().then((status) => {
      if (!cancelled) setStorage(status);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const protect = async () => {
    setAsking(true);
    setRefused(false);
    const granted = await requestPersistentStorage();
    setStorage(await readStorageStatus());
    setRefused(!granted);
    setAsking(false);
  };

  return (
    <section className="stack card">
      <h2>{t.heading}</h2>
      <dl className="grownups__compare">
        <dt>{t.storage}</dt>
        <dd>{t.protection[storage?.protection ?? 'checking']}</dd>
        {storage?.usage != null && (
          <>
            <dt>{t.used}</dt>
            <dd>{fmt(t.usedValue, { size: formatBytes(storage.usage) })}</dd>
          </>
        )}
        <dt>{t.address}</dt>
        <dd>{`${window.location.origin}${import.meta.env.BASE_URL}`}</dd>
        <dt>{t.openedAs}</dt>
        <dd>{isInstalledApp() ? t.installed : t.tab}</dd>
        {(SYNC_ENABLED || note) && (
          <>
            <dt>{t.pairing}</dt>
            <dd>
              {note?.paired ? fmt(t.paired, { date: note.pairedAt ? formatTimestampDate(note.pairedAt) : '?' }) : t.notPaired}
              {note && <span className="small muted"> · {lastSyncedText(note.lastSynced)}</span>}
            </dd>
          </>
        )}
        {note?.lost && (
          <>
            <dt>{t.lost}</dt>
            <dd>{fmt(t.lostValue, { date: formatTimestampDate(note.lost.at), reason: t.reasons[note.lost.reason] })}</dd>
          </>
        )}
      </dl>
      {storage?.protection === 'unprotected' && (
        <div className="row">
          <button type="button" className="btn" disabled={asking} onClick={() => void protect()}>
            🛡️ {asking ? t.protecting : t.protect}
          </button>
        </div>
      )}
      {refused && (
        <p className="alert" role="status">
          {t.refused}
        </p>
      )}
    </section>
  );
}
