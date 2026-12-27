import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './icons';

/** A group of rows in one thin-lined box, under its heading (the grown-ups' menus and settings). */
export function Rows({ heading, children, className }: { heading?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className ? `rows ${className}` : 'rows'} aria-label={heading}>
      {heading && <h2 className="rows__heading">{heading}</h2>}
      <ul className="rows__list">{children}</ul>
    </section>
  );
}

interface RowProps {
  icon?: IconName;
  /** An emoji in place of the icon (a reader's face). */
  face?: string;
  label: string;
  /** A second line under the label. */
  detail?: ReactNode;
  /** What it's set to, or how many, at the right. */
  value?: ReactNode;
  /** Where it goes, or what it does; neither: just a line. */
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** In the danger colour. */
  danger?: boolean;
  /** Its own control at the right (a switch), in place of the arrow. */
  control?: ReactNode;
}

/** One row: the whole line is the link or button. */
export function Row({ icon, face, label, detail, value, href, onClick, disabled, danger, control }: RowProps) {
  const body = (
    <>
      {icon && <Icon name={icon} />}
      {face && (
        <span className="rows__face" aria-hidden="true">
          {face}
        </span>
      )}
      <span className="rows__text">
        <span className="rows__label">{label}</span>
        {detail && <span className="rows__detail">{detail}</span>}
      </span>
      {value !== undefined && <span className="rows__value">{value}</span>}
      {control ?? ((href || onClick) && <Icon name="next" className="rows__next" />)}
    </>
  );
  const className = danger ? 'rows__row rows__row--danger' : 'rows__row';
  return (
    <li>
      {href ? (
        <a className={className} href={href}>
          {body}
        </a>
      ) : onClick ? (
        <button type="button" className={className} disabled={disabled} onClick={onClick}>
          {body}
        </button>
      ) : control ? (
        <label className={className}>{body}</label>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}
