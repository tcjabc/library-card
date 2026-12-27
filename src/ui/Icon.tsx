import { ICONS, type IconName } from './icons';

/**
 * One line icon in the text's colour, as tall as `.icon` says (ui/base.css). Decoration: the words
 * beside it, or its button's aria-label, name it.
 */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `icon ${className}` : 'icon'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} className={name === 'more' ? 'icon__dots' : undefined} />
    </svg>
  );
}
