import type { ReactNode } from 'react';

/** One choice of a Segmented row. */
export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** A face or an icon before the words, hidden from screen readers (the words name the choice). */
  icon?: ReactNode;
}

interface SegmentedProps<T extends string> {
  /** What the group is called, for screen readers ("Whose books"). */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Extra class names (placement on the page). */
  className?: string;
}

/**
 * A row of choices joined into one control, exactly one of them on (aria-pressed, as the Shelf's
 * filter chips). Styles: `.segmented` in ui/base.css. Pressing the one already on does nothing.
 */
export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  return (
    <div className={className ? `segmented ${className}` : 'segmented'} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="segmented__option"
          aria-pressed={option.value === value}
          onClick={() => {
            if (option.value !== value) onChange(option.value);
          }}
        >
          {option.icon && (
            <span className="segmented__icon" aria-hidden="true">
              {option.icon}
            </span>
          )}
          {option.label}
        </button>
      ))}
    </div>
  );
}
