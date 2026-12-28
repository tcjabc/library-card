import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { requestPersistentStorage } from './lib/persist';
import { installStackAudioUnlock } from './staircase/dropSound';
import { getSyncService, SYNC_ENABLED } from './sync/app';
import { trackLastInput } from './ui/quietFocus';
import './fonts.css';
import './theme.css';
import './ui/base.css';
import './ui/standins/standins.css';
import './ui/paperScreen.css';

registerSW({ immediate: true });
// Keep books and cover photos even when the device runs low on space. Silent either way.
void requestPersistentStorage();
// Sync runs whenever the app is open (only in builds with the sync adapter and a relay).
if (SYNC_ENABLED) void getSyncService();
// Page counts for the household's books, in the background (pageLookups.ts). Without it the app is whole.
void import('./books/pageLookups').then((m) => m.startPageLookups()).catch(() => undefined);
// The Family Staircase's thud may sound only after a tap: the one that opens it counts (dropSound.ts).
installStackAudioUnlock();
// Focus the app moves itself shows its ring only after a key press (quietFocus.ts).
trackLastInput();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
