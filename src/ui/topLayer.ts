/**
 * The top layer: every sheet and celebration opens with showModal() (openModal below), which puts
 * the dialog above the page, out of reach of any z-index. Something that must show above an open
 * dialog (confetti, a toast with Undo) goes inside the topmost one.
 */

/**
 * Whether an open dialog is modal (in the top layer). `:modal` is newer than our oldest browsers
 * (Chrome 105, Safari 15.4): there `matches` throws, which broke every celebration on Chrome 103
 * (the app went blank). Every dialog here is opened with showModal(), so without `:modal` an open
 * one counts as modal.
 */
export function isModal(dialog: Element): boolean {
  try {
    return dialog.matches(':modal');
  } catch {
    return true;
  }
}

/** When each dialog was opened (counting up). */
const openedNth = new WeakMap<Element, number>();
let opened = 0;

/** Opens a dialog as a modal. Every dialog here opens with this, so topModal knows which one is on top. */
export function openModal(dialog: HTMLDialogElement): void {
  dialog.showModal();
  opened += 1;
  openedNth.set(dialog, opened);
}

/**
 * The topmost open modal dialog, or null when none is open (the page is on top): the one opened
 * last, whatever its place in the page. A book's focus view opened again under a celebration is
 * earlier in the page but covers it, and a toast in the celebration couldn't be seen or tapped
 * (1.50.2). Dialogs not opened with openModal count as opened first, the last in the page on top.
 */
export function topModal(root: Pick<ParentNode, 'querySelectorAll'> = document): Element | null {
  const modals = [...root.querySelectorAll('dialog[open]')].filter(isModal);
  let top: Element | null = null;
  for (const modal of modals) {
    if (!top || (openedNth.get(modal) ?? 0) >= (openedNth.get(top) ?? 0)) top = modal;
  }
  return top;
}
