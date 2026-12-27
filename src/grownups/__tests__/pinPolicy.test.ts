import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_ACTIONS, askStep, pinStep, type PinState } from '../pinPolicy';
import { PIN_UNLOCK_MS, endGrownUpSession, isGrownUpUnlocked, isPinUnlocked, openGrownUps, unlockGrownUp, unlockPinActions } from '../session';

// Which actions the household PIN guards (src/grownups/pinPolicy.ts) and the 2-minute window
// (src/grownups/session.ts).

const SENSITIVE = ['addDevice', 'turnOffSync', 'deleteHousehold', 'resetDevice', 'restoreBackup', 'changePin', 'removePin'];
/** Everything else needs only the PIN that opened Grown-ups. */
const OTHERS = [
  'startSync', 'joinHousehold', 'syncNow', 'setPin', 'forgotPin', 'downloadBackup', 'renameHousehold', 'setTimeZone',
  'addBook', 'removeBook', 'deleteReader', 'rotateCard', 'deleteLibrary', 'deleteLoan', 'clearReads', 'printCards',
];

const state = (over: Partial<PinState> = {}): PinState => ({ hasPin: true, unlocked: false, ...over });

describe('pinStep', () => {
  it('guards exactly the listed actions', () => {
    expect([...PIN_ACTIONS].sort()).toEqual([...SENSITIVE].sort());
  });

  it('with a PIN, each guarded action asks for it', () => {
    for (const action of SENSITIVE) expect(pinStep(action, state())).toBe('ask');
  });

  it('no other action asks, in any state', () => {
    for (const action of OTHERS) {
      for (const over of [{}, { hasPin: false }]) {
        expect(pinStep(action, state(over))).toBe('none');
      }
    }
  });

  it('a PIN entered in the last 2 minutes isn’t asked again', () => {
    for (const action of SENSITIVE) expect(pinStep(action, state({ unlocked: true }))).toBe('none');
  });

  it('no PIN, synced or not: set one first (changing or removing has nothing to guard)', () => {
    for (const action of SENSITIVE) {
      expect(pinStep(action, state({ hasPin: false }))).toBe(action === 'changePin' || action === 'removePin' ? 'none' : 'setFirst');
    }
  });
});

describe('askStep: the check behind every grown-up door', () => {
  const ask = (over: Partial<Parameters<typeof askStep>[0]>) => askStep({ hasPin: true, answered: false, saving: false, ...over });

  it('a PIN is asked for, never the question', () => {
    expect(ask({})).toBe('pin');
    expect(ask({ answered: true })).toBe('pin'); // set on another device while one was being chosen here
  });

  it('without one: the question once, then choosing it, which stays up while it saves', () => {
    expect(ask({ hasPin: false })).toBe('question');
    expect(ask({ hasPin: false, answered: true })).toBe('choose');
    expect(ask({ hasPin: true, answered: true, saving: true })).toBe('choose');
  });
});

describe('the multiplication question', () => {
  it('is asked only before a first PIN and before a forgotten one goes without sync', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const src = new URL('../../', import.meta.url);
    const uses = (readdirSync(src, { recursive: true }) as string[])
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__') && readFileSync(new URL(f, src), 'utf8').includes('<ParentGate'));
    expect(uses.sort()).toEqual(['grownups/GrownUpAsk.tsx', 'grownups/pin/ForgotPin.tsx']);
  });

  it('both screens of the 12 words bring their styles (no copying, no printing) to the PIN screen', async () => {
    const { readFileSync } = await import('node:fs');
    for (const file of ['ForgotPin', 'WriteDownWords']) {
      expect(readFileSync(new URL(`../pin/${file}.tsx`, import.meta.url), 'utf8')).toContain("import '../grownups.css';");
    }
  });

  it('a forgotten PIN without sync: the question, then the wait; and never while sync might be on', async () => {
    const { readFileSync } = await import('node:fs');
    const forgot = readFileSync(new URL('../pin/ForgotPin.tsx', import.meta.url), 'utf8');
    expect(forgot.indexOf('if (SYNC_ENABLED && !status)')).toBeLessThan(forgot.indexOf('<ForgotByWaiting'));
    expect(forgot.indexOf('if (!answered) return <ParentGate')).toBeGreaterThan(0);
    expect(forgot.indexOf('if (!answered) return <ParentGate')).toBeLessThan(forgot.indexOf('setUntil(Date.now() + FORGOT_LOCAL_WAIT_MS)'));
  });

  it('coming in starts the 2-minute window at both grown-up doors; a child’s-screen check opens neither', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    expect(read('GrownUpGate.tsx')).toContain('onPass={openGrownUps}');
    expect(read('GrownUpProvider.tsx')).toContain('openGrownUps(pinHash)');
    for (const file of ['GrownUpAsk.tsx', '../screens/GrownUpCheck.tsx']) expect(read(file), file).not.toMatch(/openGrownUps|unlockGrownUp|unlockPinActions/);
  });
});

describe('the screens use it', () => {
  it('every guarded action goes through runProtected, in the screens that offer it', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const where: Record<string, string> = {
      addDevice: 'sync/SyncSection.tsx',
      turnOffSync: 'sync/SyncSection.tsx',
      deleteHousehold: 'sync/SyncSection.tsx',
      resetDevice: 'tabs/SettingsTab.tsx',
      restoreBackup: 'tabs/SettingsTab.tsx',
      changePin: 'pin/HouseholdPinSection.tsx',
      removePin: 'pin/HouseholdPinSection.tsx',
    };
    for (const action of PIN_ACTIONS) {
      expect(read(where[action]), action).toContain(`runProtected('${action}'`);
    }
    // The old gate-only path is gone from those screens.
    for (const file of new Set(Object.values(where))) expect(read(file), file).not.toContain('runAsGrownUp(');
  });
});

describe('the 2-minute window', () => {
  let now: number;

  beforeEach(() => {
    const session = new Map<string, string>();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => session.get(k) ?? null,
        setItem: (k: string, v: string) => void session.set(k, v),
        removeItem: (k: string) => void session.delete(k),
      },
    });
    now = Date.now();
    vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    unlockGrownUp();
  });

  afterEach(() => {
    endGrownUpSession();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const PIN_A = 'pbkdf2-sha256$300000$saltsaltsaltsaltsaltsa$hashAhashAhashAhashAhashAhashAhashAhashAhas';
  const PIN_B = 'pbkdf2-sha256$300000$saltsaltsaltsaltsaltsa$hashBhashBhashBhashBhashBhashBhashBhashBhas';

  it('lasts 2 minutes after a right PIN', () => {
    expect(isPinUnlocked(PIN_A)).toBe(false);
    unlockPinActions(PIN_A);
    expect(isPinUnlocked(PIN_A)).toBe(true);
    vi.advanceTimersByTime(PIN_UNLOCK_MS - 1000);
    expect(isPinUnlocked(PIN_A)).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(isPinUnlocked(PIN_A)).toBe(false);
  });

  it('starts with the PIN that opens Grown-ups, so the first guarded action doesn’t ask again', () => {
    endGrownUpSession();
    openGrownUps(PIN_A);
    expect(isGrownUpUnlocked()).toBe(true);
    expect(isPinUnlocked(PIN_A)).toBe(true);
    expect(isPinUnlocked(PIN_B)).toBe(false); // changed on another device since
    vi.advanceTimersByTime(PIN_UNLOCK_MS + 1000);
    expect(isGrownUpUnlocked()).toBe(true);
    expect(isPinUnlocked(PIN_A)).toBe(false);
  });

  it('ends when leaving Grown-ups, and doesn’t carry into a new grown-up session', () => {
    unlockPinActions(PIN_A);
    endGrownUpSession();
    expect(isPinUnlocked(PIN_A)).toBe(false);
    unlockGrownUp();
    expect(isPinUnlocked(PIN_A)).toBe(false);
    unlockPinActions(PIN_A);
    unlockGrownUp(); // passing the gate again starts a new session
    expect(isPinUnlocked(PIN_A)).toBe(false);
  });

  it('a PIN changed since (another device, or joining a household) must be entered again', () => {
    unlockPinActions(PIN_A);
    expect(isPinUnlocked(PIN_B)).toBe(false);
    expect(isPinUnlocked(null)).toBe(false);
    expect(isPinUnlocked(PIN_A)).toBe(true);
  });
});
