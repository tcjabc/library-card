import { useId, useRef } from 'react';
import { fmt, strings } from '../strings';
import { PaperIcon } from './Icon';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

/** The books (or "No books match") after the bar on the same screen. */
const RESULTS = '.cover-shelf, .book-list, .empty-state, .returned-books';

/**
 * The kids' "Find a book" bar: a big field that filters as you type (no submit button), with a
 * big ✕ to clear it. It sticks to the top of the screen while the books scroll under it (from
 * 40rem wide the whole title row sticks, with the bar in it: `.books-bar` in base.css). When it's
 * focused, the page scrolls so the books start just under it (the toggles and filters go under
 * the bar), so the on-screen keyboard leaves as many results showing as it can.
 */
export function SearchBar({ value, onChange }: SearchBarProps) {
  const t = strings.bookSearch;
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const toTop = () => {
    const el = bar.current;
    if (!el) return;
    // After the keyboard starts opening (the viewport changes size).
    window.setTimeout(() => {
      // The results after the bar on the page, and what sticks: the bar, or the title row it sits in.
      const scope = el.closest('main') ?? el.parentElement;
      const results = Array.from(scope?.querySelectorAll(RESULTS) ?? []).find((node) => el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
      const stuck = [el, el.parentElement].find((node) => node && getComputedStyle(node).position === 'sticky') ?? el;
      const target = results ? results.getBoundingClientRect().top - stuck.offsetHeight : stuck.getBoundingClientRect().top;
      if (target > 1) window.scrollBy({ top: target, behavior: 'smooth' });
    }, 150);
  };

  return (
    <div ref={bar} className="search-bar paper-tag paper-tag--wide" role="search">
      <label htmlFor={id} className="visually-hidden">
        {t.label}
      </label>
      <PaperIcon name="search" className="search-bar__icon" />
      <input
        ref={input}
        id={id}
        className="input search-bar__input"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={t.placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={toTop}
        onKeyDown={(e) => {
          // Enter just closes the keyboard: the results are already showing.
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {value !== '' && (
        <button
          type="button"
          className="search-bar__clear"
          aria-label={t.clear}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <PaperIcon name="close" />
        </button>
      )}
    </div>
  );
}

/** "No books match "…"", with a big Clear search button. */
export function NoSearchMatch({ query, onClear }: { query: string; onClear: () => void }) {
  const t = strings.bookSearch;
  return (
    <div className="empty-state stack">
      <PaperIcon name="search" className="kid-picture" />
      <p className="kid-lead">{fmt(t.noMatch, { query: query.trim() })}</p>
      <button type="button" className="btn btn--primary search-empty__clear" onClick={onClear}>
        {t.clear}
      </button>
    </div>
  );
}
