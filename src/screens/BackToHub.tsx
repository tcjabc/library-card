import { href } from '../router';
import { strings } from '../strings';
import { PaperIcon } from '../ui/Icon';

/** Back to the child's home: an arrow on a paper disc (ui/paperScreen.css), named for screen readers. */
export function BackToHub() {
  return (
    <a className="paper-disc paper-button" href={href('/hub')} aria-label={strings.common.backToHub}>
      <PaperIcon name="back" />
    </a>
  );
}
