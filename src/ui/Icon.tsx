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

/** The same icon cut from coloured paper, with a cream edge and a small shadow: the children's screens (ui/base.css, `.paper-icon`). */
export function PaperIcon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `paper-icon ${className}` : 'paper-icon'} viewBox="-3 -3 30 30" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} className="paper-icon__shadow" transform="translate(0.5 1)" />
      <path d={ICONS[name]} className="paper-icon__edge" />
      <path d={ICONS[name]} />
    </svg>
  );
}
