import type { ViewChoice } from '../lib/viewChoice';
import { strings } from '../strings';

/** One choice in the toggle: its emoji and its words. */
export interface ViewOption<V extends string> {
  view: V;
  icon: string;
  label: string;
}

/** Grid / List: the grown-up screens' choice. */
const GRID_LIST: readonly ViewOption<ViewChoice>[] = [
  { view: 'grid', icon: '▦', label: strings.bookView.grid },
  { view: 'list', icon: '☰', label: strings.bookView.list },
];

interface ViewToggleProps<V extends string> {
  view: V;
  onChange: (view: V) => void;
  /** The choices (default Grid / List). */
  options?: readonly ViewOption<V>[];
  /** What the group is called (default "Show books as"). */
  label?: string;
  /** The grown-up size: a small pair that sits in a section heading row. */
  dense?: boolean;
}

/** A row of view choices, each with an icon and a label (pressed = the one showing). */
export function ViewToggle<V extends string = ViewChoice>({ view, onChange, options, label, dense = false }: ViewToggleProps<V>) {
  const choices = options ?? (GRID_LIST as unknown as readonly ViewOption<V>[]);
  return (
    <div className={`chip-row view-toggle${dense ? ' view-toggle--dense chip-row--dense' : ''}`} role="group" aria-label={label ?? strings.bookView.label}>
      {choices.map((choice) => (
        <button key={choice.view} type="button" className="chip" aria-pressed={view === choice.view} onClick={() => onChange(choice.view)}>
          <span aria-hidden="true">{choice.icon}</span> {choice.label}
        </button>
      ))}
    </div>
  );
}
