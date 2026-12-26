import { useId } from 'react';
import { fmt, strings } from '../strings';

const t = strings.grownups.customJourneys;

interface LengthPickerProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Lengths offered in one tap; one below `min` is disabled. */
  presets: readonly number[];
  onChange: (value: number) => void;
  help?: string;
  /** Grown-up sized chips. */
  dense?: boolean;
}

/** How many books a journey takes: − and + around the number, and presets. */
export function LengthPicker({ label, value, min, max, presets, onChange, help, dense }: LengthPickerProps) {
  const labelId = useId();
  const helpId = useId();
  return (
    <div className="stack">
      <p className="field-label" id={labelId}>
        {label}
      </p>
      <div className="stepper" role="group" aria-labelledby={labelId} aria-describedby={help ? helpId : undefined}>
        <button type="button" className="btn btn--round" aria-label={t.lengthLess} disabled={value <= min} onClick={() => onChange(value - 1)}>
          −
        </button>
        <output className="stepper__value" aria-live="polite">
          {value}
        </output>
        <button type="button" className="btn btn--round" aria-label={t.lengthMore} disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
      <div className={dense ? 'chip-row chip-row--dense' : 'chip-row'} role="group" aria-labelledby={labelId}>
        {presets.map((count) => (
          <button key={count} type="button" className="chip" aria-pressed={value === count} disabled={count < min} onClick={() => onChange(count)}>
            {fmt(t.lengthPreset, { count })}
          </button>
        ))}
      </div>
      {help && (
        <p className="small muted" id={helpId}>
          {help}
        </p>
      )}
    </div>
  );
}
