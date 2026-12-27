/**
 * Which grown-up actions the household PIN guards, and what to do before one runs.
 * Everything else in Grown-ups needs only the PIN that opened it (GrownUpAsk).
 *
 * - The household has a PIN: ask for it, unless it was entered in the last 2 minutes of this
 *   grown-up session, coming in included (session.ts isPinUnlocked, openGrownUps).
 * - No PIN (removed or replaced since coming in): set one first (when syncing, with the "write the
 *   words down" step), then go on.
 */

export const PIN_ACTIONS = [
  /** Sync devices → Add a device (shows the 12 words). */
  'addDevice',
  /** Sync devices → Turn off sync on this device. */
  'turnOffSync',
  /** Sync devices → Delete household from all devices. */
  'deleteHousehold',
  /** Settings → Reset this device. */
  'resetDevice',
  /** Settings → Restore from backup. */
  'restoreBackup',
  /** Settings → Household PIN → Change. */
  'changePin',
  /** Settings → Household PIN → Remove. */
  'removePin',
] as const;

export type PinAction = (typeof PIN_ACTIONS)[number];

export type PinStep = 'none' | 'ask' | 'setFirst';

export interface PinState {
  /** The household has a PIN. */
  hasPin: boolean;
  /** The PIN was entered in the last 2 minutes of this grown-up session. */
  unlocked: boolean;
}

export const isPinAction = (action: string): action is PinAction => (PIN_ACTIONS as readonly string[]).includes(action);

export type AskStep = 'pin' | 'question' | 'choose';

/**
 * What the check behind every grown-up door shows (GrownUpAsk): the PIN; or, without one, the
 * multiplication question and then choosing the first PIN. A PIN that turns up meanwhile (another
 * device set it) is asked for, unless it's the one being saved here.
 */
export function askStep({ hasPin, answered, saving }: { hasPin: boolean; answered: boolean; saving: boolean }): AskStep {
  if (saving) return 'choose';
  if (hasPin) return 'pin';
  return answered ? 'choose' : 'question';
}

/** What has to happen before `action` runs. Any action not in PIN_ACTIONS: nothing. */
export function pinStep(action: string, { hasPin, unlocked }: PinState): PinStep {
  if (!isPinAction(action)) return 'none';
  if (hasPin) return unlocked ? 'none' : 'ask';
  // Changing or removing needs a PIN to exist; without one there is nothing to guard.
  if (action === 'changePin' || action === 'removePin') return 'none';
  return 'setFirst';
}
