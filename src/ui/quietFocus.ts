/**
 * Focus the app moves itself (a dialog's first control when it opens, a menu's first item, the
 * cover a view closes back to) shows the focus ring only after a key press (1.39.1).
 *
 * Browsers decide whether such a focus "is visible" with their own rules, and Safari on iPhone
 * and iPad shows the ring after a tap: a tapped button there doesn't take the focus, so the ✕ a
 * sheet focuses as it opens came up with an orange ring. The focus still moves (keyboard and
 * screen-reader users land in the dialog, and back on the cover); after a tap or a click the
 * element it lands on is marked QUIET_FOCUS, and base.css draws no ring on a marked element.
 * The mark goes when it loses the focus or a key is pressed, so keyboard navigation shows the
 * ring as before. Install once: trackLastInput() in main.tsx.
 */

export type LastInput = 'keyboard' | 'pointer' | null;

/** The attribute base.css hides the focus ring on. */
export const QUIET_FOCUS = 'data-quiet-focus';

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'AltGraph']);

/** Whether a key press counts as keyboard use: a lone modifier or a shortcut (Cmd+Tab) doesn't. */
export function countsAsKeyboard(event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>): boolean {
  return !MODIFIERS.has(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey;
}

/** Whether focus the app moves now should show no ring: unless the last input was a key press (none yet counts as quiet). */
export function quietFocusWanted(last: LastInput): boolean {
  return last !== 'keyboard';
}

let last: LastInput = null;

/** The last input seen: a key press or a pointer (touch, pen, mouse) press. */
export function lastInput(): LastInput {
  return last;
}

function unmark(el: Element) {
  el.removeAttribute(QUIET_FOCUS);
}

function mark(el: HTMLElement) {
  if (el.hasAttribute(QUIET_FOCUS)) return;
  el.setAttribute(QUIET_FOCUS, '');
  el.addEventListener('blur', () => unmark(el), { once: true });
}

/** Watches key and pointer presses (capturing, before any handler moves the focus). Returns a stop function. */
export function trackLastInput(doc: Document = document): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (!countsAsKeyboard(event)) return;
    last = 'keyboard';
    for (const el of doc.querySelectorAll(`[${QUIET_FOCUS}]`)) unmark(el);
  };
  const onPointer = () => {
    last = 'pointer';
  };
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('pointerdown', onPointer, true);
  return () => {
    doc.removeEventListener('keydown', onKey, true);
    doc.removeEventListener('pointerdown', onPointer, true);
  };
}

/** Moves the focus to `el`, without the ring unless the last input was a key press. */
export function focusQuietly(el: HTMLElement | null | undefined, options?: FocusOptions): void {
  if (!el) return;
  const quiet = quietFocusWanted(last);
  // Marked first, so the ring is never drawn, not even for a frame.
  if (quiet) mark(el);
  el.focus(options);
  if (quiet && el.ownerDocument.activeElement !== el) unmark(el);
}

/**
 * Right after showModal(), which focuses the dialog's first control itself: no ring on it unless
 * the dialog was opened from the keyboard.
 */
export function quietDialogStart(dialog: HTMLDialogElement): void {
  if (!quietFocusWanted(last)) return;
  const active = dialog.ownerDocument.activeElement;
  if (active && active !== dialog && dialog.contains(active)) mark(active as HTMLElement);
}
