/**
 * The top layer: every sheet and celebration opens with showModal(), which puts the dialog above
 * the page, out of reach of any z-index. Something that must show above an open dialog (confetti,
 * a toast with Undo) goes inside the topmost one.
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

/**
 * The topmost open modal dialog, or null when none is open (the page is on top). Dialogs opened
 * one over another are later in the page (a sheet that opens another renders it inside, or after,
 * itself), so the last open one is on top.
 * (Plain indexing, not Array.prototype.at: one fewer API that needs Safari 15.4.)
 */
export function topModal(root: Pick<ParentNode, 'querySelectorAll'> = document): Element | null {
  const modals = [...root.querySelectorAll('dialog[open]')].filter(isModal);
  return modals[modals.length - 1] ?? null;
}
