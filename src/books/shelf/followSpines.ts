/**
 * Copies each flat spine's rise, growth and push (SpineRow writes them on the spine's book, a frame
 * at a time or eased) to the follow box of the 3D book standing in for it, as a 3D scale so the
 * book's depth grows with it. The 3D book's own slide and tip are inside that box, so it is never
 * wider than its flat spine and stays in its slot as the row moves.
 */
export function followSpines(row: HTMLElement | null) {
  if (!row) return;
  for (const box of row.querySelectorAll<HTMLElement>('.book3d-follow')) {
    const flat = row.querySelector<HTMLElement>(`.spine[data-index="${box.dataset.index}"] .spine__book`);
    const t = flat ? flat.style.transform.replace(/scale\(([^)]+)\)/, 'scale3d($1, $1, $1)') : '';
    if (box.style.transform !== t) box.style.transform = t;
  }
}
