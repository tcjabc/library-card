import type { SegmentedOption } from './Segmented';

interface TagChoicesProps<T extends string> {
  /** What the group is called, for screen readers ("Whose books"). */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Extra class names (placement on the page). */
  className?: string;
}

/** The children's row of choices: a paper tag each, exactly one of them on and blue (paperScreen.css). Grown-ups have Segmented. */
export function TagChoices<T extends string>({ label, options, value, onChange, className }: TagChoicesProps<T>) {
  return (
    <div className={className ? `books-filters ${className}` : 'books-filters'} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`paper-tag paper-tag--${option.value === value ? 'chosen' : 'filter'} books-filter`}
          aria-pressed={option.value === value}
          onClick={() => {
            if (option.value !== value) onChange(option.value);
          }}
        >
          {option.icon && (
            <span className="books-filter__icon" aria-hidden="true">
              {option.icon}
            </span>
          )}
          {option.label}
        </button>
      ))}
    </div>
  );
}
