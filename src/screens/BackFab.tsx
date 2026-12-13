import { href } from '../router';
import { strings } from '../strings';

/**
 * Back to the hub as a round button that stays in the top-left corner however far the page scrolls
 * (`.back-fab`, docs/layout.md): an arrow, named for screen readers by the same "Back" as BackToHub.
 * Render it beside the screen's <main>, not inside: a page's own rules for its children (the journey
 * scene's) would otherwise reach it. Dialogs and sheets open above it.
 */
export function BackFab() {
  return (
    <a className="back-fab" href={href('/hub')} aria-label={strings.common.backToHub}>
      <span aria-hidden="true">←</span>
    </a>
  );
}
