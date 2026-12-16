/**
 * Copies each flat spine's rise, growth and push (SpineRow writes them on the spine's book, a frame
 * at a time or eased) to the follow box of the 3D book standing in for it. SpineRow writes the 3D
 * book's own copy beside the flat one (data-follow): a 3D scale, so the book's depth grows with it,
 * really set back where the flat book only seems to be, leaning as the real boxes' room allows
 * (none near the middle, where books come out). The 3D book's own slide and tip are inside that
 * box, so it is never wider than its flat book and stays in its slot as the row moves.
 */
export function followSpines(row: HTMLElement | null) {
  if (!row) return;
  for (const box of row.querySelectorAll<HTMLElement>('.book3d-follow')) {
    const flat = row.querySelector<HTMLElement>(`.spine[data-index="${box.dataset.index}"] .spine__book`);
    const t = flat?.dataset.follow ?? '';
    if (box.style.transform !== t) box.style.transform = t;
  }
}
