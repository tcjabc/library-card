import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCardToken } from '../cards/cardUrl';
import { HOUSEHOLD_ID, useDataQuery, type DataStore } from '../data';
import { href, navigate, useHashQuery } from '../router';
import { Scanner, type ScanResult } from '../scan/Scanner';
import { signInGrownUpReader } from '../session/grownUpReader';
import { looksLikePairingCode } from '../sync/pairingCode';
import { fmt, strings } from '../strings';
import { Icon, PaperIcon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { GrownUpSignIn } from './GrownUpSignIn';
import { GrownUpsLink } from './GrownUpsLink';
import { useLaunch } from '../launch/useLaunch';
import { LaunchShelf } from './LaunchShelf';
import { splashTiles, type SplashTile } from './splashTiles';

const NOTICE_MS = 3500;
/** More readers than this get smaller tiles, three to a row on a phone. */
const MANY_READERS = 4;

/**
 * #/ — the big "Scan your library card!" button and a tile for each reader.
 * #/scan — the card scanner (from the button, or a child's tile: #/scan?reader=<id>).
 * Any valid card signs in as that card's reader, whoever's tile was tapped.
 */
export function Splash({ scanning = false }: { scanning?: boolean }) {
  return scanning ? <CardScanner /> : <ReaderPicker />;
}

function ReaderPicker() {
  const t = strings.splash;
  // Under sync, readers hidden by a card-token clash aren't in the list (as everywhere).
  const query = useCallback((s: DataStore) => s.listReaders(HOUSEHOLD_ID), []);
  const { data: readers } = useDataQuery(query, ['readers']);
  const tiles = splashTiles(readers ?? []);
  // Children's reads waiting for a grown-up: shown on the grown-ups' tiles.
  const toCheckQuery = useCallback((s: DataStore) => s.listPendingReads(HOUSEHOLD_ID).then((list) => list.length), []);
  const { data: toCheck = 0 } = useDataQuery(toCheckQuery, ['read_events']);
  /** A grown-up's tile was tapped: the household PIN first. */
  const [signingIn, setSigningIn] = useState<SplashTile['reader'] | null>(null);
  // The launch intro (docs/launch.md): while the shelf zooms out, the content waits, then fades in.
  const launch = useLaunch();

  const open = (tile: SplashTile) => {
    if (tile.signIn === 'tap') setSigningIn(tile.reader);
    else navigate(`/scan?reader=${encodeURIComponent(tile.reader.id)}`);
  };

  return (
    <main className={`page page--kid page--sky splash splash--home${launch.zoomed ? ' splash--launch-zoom' : ''}`}>
      <header className="splash__header">
        <LaunchShelf shown={launch.shown} zoom={launch.zoomAllowed} onZoom={launch.onZoom} onEnd={launch.onEnd} />
        <h1 className="visually-hidden">{strings.app.name}</h1>
      </header>
      <div className="splash__content">
        <a className="splash__scan paper-tag paper-tag--scan" href={href('/scan')}>
          <Icon name="scan" /> {t.title}
        </a>
        {tiles.length > 0 && (
          <section className="splash__readers" aria-labelledby="splash-readers">
            <h2 className="splash__who paper-tag" id="splash-readers">
              {t.whoIsReading}
            </h2>
            <ul className={tiles.length > MANY_READERS ? 'reader-tiles reader-tiles--many' : 'reader-tiles'}>
              {tiles.map((tile) => (
                <li key={tile.reader.id}>
                  <button
                    type="button"
                    className="reader-tile paper-tag paper-tag--tile"
                    aria-label={
                      tile.signIn === 'card'
                        ? fmt(t.tileCard, { name: tile.reader.display_name })
                        : fmt(toCheck > 0 ? t.tileOpenWithCount : t.tileOpen, { name: tile.reader.display_name, count: toCheck })
                    }
                    onClick={() => open(tile)}
                  >
                    <span className="reader-tile__avatar" aria-hidden="true">
                      {tile.reader.avatar}
                      {tile.signIn === 'card' && <PaperIcon name="card" className="reader-tile__badge" />}
                    </span>
                    <span className="reader-tile__name" aria-hidden="true">
                      {tile.reader.display_name}
                    </span>
                    {tile.signIn === 'tap' && toCheck > 0 && (
                      <span className="reader-tile__to-check" aria-hidden="true">
                        <Icon name="check" />
                        {fmt(t.tileCount, { count: toCheck })}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <footer className="splash__footer">
          <GrownUpsLink />
        </footer>
      </div>
      {signingIn && (
        <Sheet title={fmt(strings.grownUpSignIn.title, { name: signingIn.display_name })} onClose={() => setSigningIn(null)}>
          <GrownUpSignIn
            reader={signingIn}
            onPass={(pinHash) => {
              signInGrownUpReader(signingIn.id, pinHash);
              setSigningIn(null);
              navigate('/hub');
            }}
            onCancel={() => setSigningIn(null)}
          />
        </Sheet>
      )}
    </main>
  );
}

function CardScanner() {
  const t = strings.splash;
  const readerId = useHashQuery().get('reader');
  const query = useCallback((s: DataStore) => (readerId ? s.getReader(readerId) : Promise.resolve(null)), [readerId]);
  const { data: forReader } = useDataQuery(query, ['readers']);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onResult = useCallback(
    ({ value }: ScanResult) => {
      const token = parseCardToken(value);
      if (token) {
        navigate(`/card/${encodeURIComponent(token)}`);
        return;
      }
      // A sync pairing code (12 words) is for grown-ups; keep scanning for a card.
      setNotice(looksLikePairingCode(value) ? t.grownUpCode : t.notACard);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
    },
    [t.notACard, t.grownUpCode],
  );

  return (
    <main className="page page--kid page--sky splash">
      <header className="splash__header">
        <p className="splash__emoji" aria-hidden="true">
          {forReader?.avatar ?? '📚'}
        </p>
        <h1 className="kid-title">{forReader ? t.scanYourCard : t.title}</h1>
      </header>
      <Scanner formats="qr_code" camera="card" hint={t.cardGuide} onResult={onResult} notice={notice} className="splash__scanner" />
      <footer className="splash__footer">
        <button type="button" className="btn btn--quiet back-link" onClick={() => navigate('/', { replace: true })}>
          <span aria-hidden="true">←</span> {t.back}
        </button>
      </footer>
    </main>
  );
}
