import { href } from '../router';
import { strings } from '../strings';
import { PaperIcon } from '../ui/Icon';

/**
 * The small "Grown-ups" link (splash and hub). It opens #/grownups, whose route shows the
 * parent gate first (see App), so every entry point goes through the same gate.
 */
export function GrownUpsLink({ className, icon }: { className?: string; icon?: boolean }) {
  return (
    <a className={className ? `link-quiet ${className}` : 'link-quiet'} href={href('/grownups')}>
      {icon && <PaperIcon name="pin" />}
      {strings.splash.grownUps}
    </a>
  );
}
