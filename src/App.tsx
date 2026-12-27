import { lazy, Suspense, useEffect } from 'react';
import { GrownUpGate } from './grownups/GrownUpGate';
import { GrownUpProvider } from './grownups/GrownUpProvider';
import { paperPage } from './journeys/paperThemes';
import { matchPath, navigate, useHashPath } from './router';
import { CardLink } from './screens/CardLink';
import { Hub } from './screens/Hub';
import { CelebrationHost } from './screens/journeys/CelebrationHost';
import { FamilyStaircase } from './screens/journeys/FamilyStaircase';
import { JourneyGallery } from './screens/journeys/JourneyGallery';
import { LibraryBooks } from './screens/library/LibraryBooks';
import { Shelf } from './screens/Shelf';
import { Splash } from './screens/Splash';
import { GrownUpReaderGuard } from './session/GrownUpReaderGuard';
import { HouseholdTimeZone } from './session/HouseholdTimeZone';
import { RequireReader } from './session/RequireReader';
import { useActiveReader } from './session/activeReader';
import { strings } from './strings';
import { lookFor, useLook } from './ui/look';
import { tabPath } from './grownups/helpers';
import { ToastProvider } from './ui/Toast';
import { UpdatingNotice } from './ui/UpdatingNotice';

const FamilyStack = lazy(() => import('./screens/journeys/FamilyStack'));
// The journey screen and its scenes load on demand (each scene its own chunk, JourneyScene.tsx).
const JourneyScreen = lazy(() => import('./screens/journeys/JourneyScreen').then((m) => ({ default: m.JourneyScreen })));
const DevPage = lazy(() => import('./dev/DevPage'));
const StackDevPage = lazy(() => import('./dev/StackDevPage'));
const SpineShelfPage = lazy(() => import('./books/shelf/SpineShelfPage'));
const PaperPage = lazy(() => import('./screens/journeys/paper/PaperPage'));
const GrownUpsArea = lazy(() => import('./grownups/GrownUpsArea'));

export function App() {
  return (
    <ToastProvider>
      <GrownUpProvider>
        <UpdatingNotice />
        <HouseholdTimeZone />
        <GrownUpReaderGuard />
        <Routes />
        <CelebrationHost />
      </GrownUpProvider>
    </ToastProvider>
  );
}

function Routes() {
  const path = useHashPath();
  const { reader: active } = useActiveReader();
  useLook(lookFor(path, active));

  // Each screen starts at the top, as it would on a new page.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  if (path === '/') return <Splash />;
  if (path === '/scan') return <Splash scanning />;

  const card = matchPath('/card/:token', path);
  if (card) return <CardLink key={card.token} token={card.token} />;

  if (path === '/grownups' || path.startsWith('/grownups/')) {
    return (
      <GrownUpGate>
        <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
          <GrownUpsArea path={path} />
        </Suspense>
      </GrownUpGate>
    );
  }

  switch (path) {
    case '/hub':
      return <RequireReader>{(reader) => (reader.kind === 'grown_up' ? <GoTo path={tabPath('home')} /> : <Hub reader={reader} />)}</RequireReader>;
    case '/shelf':
      return <RequireReader>{(reader) => (reader.kind === 'grown_up' ? <GoTo path={tabPath('books')} /> : <Shelf reader={reader} />)}</RequireReader>;
    case '/library':
      return <RequireReader>{(reader) => (reader.kind === 'grown_up' ? <GoTo path={tabPath('loans')} /> : <LibraryBooks reader={reader} />)}</RequireReader>;
    case '/journeys':
      return <RequireReader>{(reader) => (reader.kind === 'grown_up' ? <GoTo path={tabPath('home')} /> : <JourneyGallery reader={reader} />)}</RequireReader>;
    case '/journey':
      return (
        <RequireReader>
          {(reader) =>
            // No journeys for grown-ups (1.66.0): theirs stay stored and just don't show.
            reader.kind === 'grown_up' ? (
              <GoTo path={tabPath('home')} />
            ) : (
              <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
                <JourneyScreen reader={reader} />
              </Suspense>
            )
          }
        </RequireReader>
      );
    case '/check':
      // Reads to check moved to the grown-ups' Home (1.67.0). Children go to their own home.
      return <RequireReader>{(reader) => <GoTo path={reader.kind === 'grown_up' ? tabPath('check') : '/hub'} />}</RequireReader>;
    case '/staircase':
      return (
        <RequireReader>
          {(reader) => (
            <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
              <FamilyStack key={reader.id} reader={reader} />
            </Suspense>
          )}
        </RequireReader>
      );
    case '/staircase/old':
      // The zig-zag staircase from before the pile, kept for comparison (developer tools link here).
      return <RequireReader>{(reader) => <FamilyStaircase reader={reader} />}</RequireReader>;
    case '/dev':
      return (
        <GrownUpGate>
          <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
            <DevPage />
          </Suspense>
        </GrownUpGate>
      );
    case '/dev/stack':
      return (
        <GrownUpGate>
          <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
            <StackDevPage />
          </Suspense>
        </GrownUpGate>
      );
    case '/dev/shelf':
      // The spine shelf prototype: the active reader's real books (developer tools link here).
      return (
        <GrownUpGate>
          <RequireReader>
            {(reader) => (
              <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
                <SpineShelfPage key={reader.id} reader={reader} />
              </Suspense>
            )}
          </RequireReader>
        </GrownUpGate>
      );
    default: {
      // A journey in cut paper, with pretend books, at any motion level (developer tools link here).
      const paper = paperPage(path);
      if (!paper) return <NotFound />;
      return (
        <GrownUpGate>
          <Suspense fallback={<p className="page muted">{strings.common.loading}</p>}>
            <PaperPage key={paper} theme={paper} />
          </Suspense>
        </GrownUpGate>
      );
    }
  }
}

function NotFound() {
  return <GoTo path="/" />;
}

/** Sends them on, leaving nothing behind for the back button. */
function GoTo({ path }: { path: string }) {
  useEffect(() => navigate(path, { replace: true }), [path]);
  return null;
}
