import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useDataQuery, type DataStore, type Reader } from '../data';
import { useToday } from '../lib/clock';
import { formatLongDate } from '../lib/dates';
import { NotesSection } from '../notes/NotesSection';
import { href, navigate, useHashQuery } from '../router';
import { getActiveReaderId } from '../session/activeReader';
import { signOutGrownUpReader } from '../session/grownUpReader';
import { useSignedInGrownUp } from '../session/useSignedInGrownUp';
import { fmt, strings } from '../strings';
import { SYNC_ENABLED } from '../sync/app';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/icons';
import { Segmented } from '../ui/Segmented';
import { GROWN_UP_PAGES, GROWN_UP_TABS, parseGrownUpsPath, tabPath, type GrownUpPage, type GrownUpTab } from './helpers';
import { dayPart } from './home/homeData';
import { PinGuardProvider } from './pin/PinGuardProvider';
import { ScanAnything } from './scan/ScanAnything';
import { endGrownUpSession } from './session';
import { SyncIndicator } from './sync/SyncIndicator';
import { BooksTab } from './tabs/BooksTab';
import { CheckTab } from './tabs/CheckTab';
import { CardsTab } from './tabs/CardsTab';
import { HomeTab } from './tabs/HomeTab';
import { LibrariesTab } from './tabs/LibrariesTab';
import { LoansTab } from './tabs/LoansTab';
import { ReadersTab } from './tabs/ReadersTab';
import { SettingsTab } from './tabs/SettingsTab';
import { ThisDeviceSection } from './tabs/ThisDeviceSection';
import type { TabProps } from './tabs/types';
import './grownups.css';

/** Custom journeys (1.26.0): their own chunk. */
const JourneysSection = lazy(() => import('./journeys/JourneysSection'));

/** The grown-ups' Bookstack is its own chunk (the spine shelf comes with it). */
const GrownUpStack = lazy(() => import('./stack/GrownUpStack'));

const TAB_ICONS: Record<GrownUpTab, IconName> = { home: 'home', books: 'books', family: 'family', settings: 'settings' };

/** How many books are on the shelf and out on loan (for the two choices' labels). */
async function countBooks(s: DataStore, householdId: string | undefined) {
  if (!householdId) return null;
  const [shelf, borrowed] = await Promise.all([s.listHomeItems(householdId), s.listLoans(householdId, { active: true })]);
  return { shelf: shelf.length, borrowed: borrowed.length };
}

const householdQuery = (s: DataStore) => s.getCurrentHousehold();

/**
 * #/grownups/<page> — the grown-ups' one space, behind the household PIN (GrownUpGate, see App), in
 * the plain look: four tabs (Home, Books, Family, Settings) in a bar along the bottom of a phone and
 * down the left of anything wider, with one Scan button for adding, borrowing and returning. Each page has its own hash, so the back button moves between them.
 * A grown-up signed in as a reader has their own reading here too; one who came by the "Grown-ups"
 * link and the PIN has everything but that. Leaving is on Home: "Not you?" or "Back to readers".
 */
export default function GrownUpsArea({ path }: { path: string }) {
  const t = strings.grownups;
  const page = parseGrownUpsPath(path);
  const tab = page && GROWN_UP_PAGES[page];
  const { data: household, store, error } = useDataQuery(householdQuery, ['households']);
  const householdId = household?.id;
  const countQuery = useCallback((s: DataStore) => countBooks(s, householdId), [householdId]);
  const { data: counts } = useDataQuery(countQuery, ['home_items', 'loans']);
  const reader = useSignedInGrownUp();
  const today = useToday();
  const [scanning, setScanning] = useState(false);

  // The bare #/grownups (and an unknown page) opens Home.
  useEffect(() => {
    if (!page) navigate(tabPath('home'), { replace: true });
  }, [page]);

  const leave = () => {
    if (reader) {
      signOutGrownUpReader();
      navigate('/');
      return;
    }
    endGrownUpSession();
    navigate(getActiveReaderId() ? '/hub' : '/');
  };
  const part = t.homeTab.greeting[dayPart(new Date().getHours())];
  const greeting = reader ? fmt(t.homeTab.greetingName, { greeting: part, name: reader.display_name }) : part;
  // A page under a tab has a way back to it, and its own title. Books' three are side by side instead.
  const under = page && tab && page !== tab && tab !== 'books' ? tab : null;
  const person = useHashQuery().get('reader');
  const parts = (Object.keys(GROWN_UP_PAGES) as GrownUpPage[]).filter((p) => GROWN_UP_PAGES[p] === tab);

  return (
    <div className="grownups">
      <nav className="gu-nav" aria-label={t.navLabel}>
        {/* What a toast keeps clear of: the bar at the bottom, never the rail at the side. */}
        <span className="gu-nav__floor" data-toast-clear aria-hidden="true" />
        <button type="button" className="gu-nav__scan" disabled={!store || !household} onClick={() => setScanning(true)}>
          <span className="gu-nav__scan-icon">
            <Icon name="scan" />
          </span>
          <span className="gu-nav__label">{t.scan.button}</span>
        </button>
        {GROWN_UP_TABS.map((id) => (
          <a key={id} className="gu-nav__item" href={href(tabPath(id))} aria-current={id === tab ? 'page' : undefined}>
            <Icon name={TAB_ICONS[id]} />
            <span className="gu-nav__label">{t.tabs[id]}</span>
          </a>
        ))}
      </nav>

      <main className={tab !== 'books' ? 'grownups__main' : page === 'books' ? 'grownups__main grownups__main--books' : 'grownups__main grownups__main--books grownups__main--loans'}>
        {page !== 'stack' && !(page === 'family' && person) && (
          <header className="grownups__header">
            <div className="grownups__title">
              {page === 'home' && <p className="muted small">{formatLongDate(today)}</p>}
              {under && (
                <a className="btn btn--small grownups__back" href={href(tabPath(under))}>
                  <Icon name="back" /> {t.tabs[under]}
                </a>
              )}
              <h1>{page === 'home' ? greeting : under && page ? t.parts[page] : t.tabs[tab ?? 'home']}</h1>
            </div>
            {SYNC_ENABLED && <SyncIndicator />}
            {page === 'home' && (
              <button type="button" className="btn grownups__leave" onClick={leave}>
                {reader ? <span aria-hidden="true">{reader.avatar}</span> : <Icon name="leave" />}
                {reader ? t.homeTab.notYou : t.backToReaders}
              </button>
            )}
          </header>
        )}
        {page && tab === 'books' && (
          <Segmented
            className="grownups__parts"
            label={t.partsLabel}
            options={parts.map((value) => {
              const count = value === 'books' ? counts?.shelf : value === 'loans' ? counts?.borrowed : undefined;
              return { value, label: count ? fmt(t.parts.counted, { label: t.parts[value], count }) : t.parts[value] };
            })}
            value={page}
            onChange={(next) => navigate(tabPath(next), { replace: true })}
          />
        )}
        {error && (
          <p className="alert alert--danger" role="alert">
            {fmt(t.storageError, { message: error.message })}
          </p>
        )}
        {/* The rest of Settings needs the database; what this device knows about its storage doesn't. */}
        {error && !household && tab === 'settings' && <ThisDeviceSection />}
        {store && household && page && (
          <PinGuardProvider store={store} household={household}>
            <div className={under ? 'grownups__page grownups__page--under' : 'grownups__page'}>
              <PageContent page={page} reader={reader} store={store} household={household} />
            </div>
            {scanning && <ScanAnything store={store} household={household} onClose={() => setScanning(false)} />}
          </PinGuardProvider>
        )}
      </main>
    </div>
  );
}

/** The Bookstack is a signed-in grown-up's own: anyone else's opens Home. */
function GoHome() {
  useEffect(() => navigate(tabPath('home'), { replace: true }), []);
  return null;
}

function PageContent({ page, reader, ...props }: TabProps & { page: GrownUpPage; reader: Reader | null }) {
  switch (page) {
    case 'home':
      return <HomeTab {...props} />;
    case 'stack':
      return reader ? (
        <Suspense fallback={<p className="muted">{strings.common.loading}</p>}>
          <GrownUpStack key={reader.id} store={props.store} reader={reader} />
        </Suspense>
      ) : (
        <GoHome />
      );
    case 'check':
      return <CheckTab {...props} />;
    case 'books':
      return <BooksTab {...props} />;
    case 'loans':
      return <LoansTab {...props} />;
    case 'returned':
      return <LoansTab {...props} returned />;
    case 'family':
      return <ReadersTab {...props} />;
    case 'cards':
      return <CardsTab {...props} />;
    case 'notes':
      return <NotesSection {...props} />;
    case 'journeys':
      return (
        <Suspense fallback={<p className="muted">{strings.common.loading}</p>}>
          <JourneysSection {...props} />
        </Suspense>
      );
    case 'libraries':
      return <LibrariesTab {...props} />;
    default:
      return <SettingsTab {...props} page={page} />;
  }
}
