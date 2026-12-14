import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Reader } from '../../data';
import { href } from '../../router';
import { strings } from '../../strings';
import { BookFocus } from '../../ui/BookFocus';
import { LANDSCAPE_BAND, PHONE_LANDSCAPE_BAND, useMediaQuery } from '../../ui/layoutBands';
import { Segmented } from '../../ui/Segmented';
import { CoverShelf } from './CoverShelf';
import { SpineShelf, type SpineLayout } from './SpineShelf';
import { SPINE_ROOM_QUERY } from './spineLayout';
import { useHomeSpines, useLibrarySpines, type SpineSource } from './spineSources';

/**
 * #/dev/shelf — the spine shelf prototype (docs/layout.md), behind the developer tools' gate and
 * linked only from them: My Bookshelf or Library Books as one row of spines with the selected book
 * big above it (or beside it), for the active reader, with real books and real buttons. Not on
 * either screen yet. Where there's no room for spines (SPINE_ROOM_QUERY: a phone upright) it says
 * so and shows Covers, as those screens would. On a phone on its side the panel is always on the
 * left and the bar is one slim row with the choices in an Options menu. The choices last for the tab.
 */

type Source = 'home' | 'library';

interface Choices {
  source: Source;
  layout: SpineLayout;
  falloff: boolean;
}

const CHOICES_KEY = 'library-card:dev-spines';
const t = strings.dev;

function readChoices(): Choices {
  const fallback: Choices = { source: 'home', layout: 'top', falloff: true };
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(CHOICES_KEY) ?? 'null') as Partial<Choices> | null;
    return {
      source: saved?.source === 'library' ? 'library' : fallback.source,
      layout: saved?.layout === 'side' ? 'side' : fallback.layout,
      falloff: saved?.falloff !== false,
    };
  } catch {
    return fallback;
  }
}

export default function SpineShelfPage({ reader }: { reader: Reader }) {
  const [choices, setChoices] = useState(readChoices);
  const room = useMediaQuery(SPINE_ROOM_QUERY);
  const band = useMediaQuery(LANDSCAPE_BAND);
  const phone = useMediaQuery(PHONE_LANDSCAPE_BAND);
  const slim = room && phone;
  const choose = (next: Partial<Choices>) => {
    const all = { ...choices, ...next };
    setChoices(all);
    try {
      window.sessionStorage.setItem(CHOICES_KEY, JSON.stringify(all));
    } catch {
      // Kept for this page only.
    }
  };

  const source = (
    <Segmented
      label={t.spineSource}
      value={choices.source}
      onChange={(source) => choose({ source })}
      options={[
        { value: 'home', label: t.spineSourceHome },
        { value: 'library', label: t.spineSourceLibrary },
      ]}
    />
  );
  const falloff = (
    <Segmented
      label={t.spineFalloff}
      value={choices.falloff ? 'on' : 'off'}
      onChange={(v) => choose({ falloff: v === 'on' })}
      options={[
        { value: 'on', label: t.spineOn },
        { value: 'off', label: t.spineOff },
      ]}
    />
  );

  const bar = slim ? (
    <header className="spine-page__bar spine-page__bar--slim">
      <a href={href('/dev')} className="btn btn--small spine-page__back" aria-label={t.spineBack}>
        <span aria-hidden="true">←</span>
      </a>
      <h1 className="spine-page__title">{t.spineTitle}</h1>
      <OptionsMenu>
        {source}
        {falloff}
      </OptionsMenu>
    </header>
  ) : (
    <header className="spine-page__bar">
      <a href={href('/dev')} className="btn btn--small back-link">
        <span aria-hidden="true">←</span> {t.spineBack}
      </a>
      <h1 className="spine-page__title">{t.spineTitle}</h1>
      {source}
      {room && band && (
        <Segmented
          label={t.spineLayout}
          value={choices.layout}
          onChange={(layout) => choose({ layout })}
          options={[
            { value: 'top', label: t.spineLayoutTop },
            { value: 'side', label: t.spineLayoutSide },
          ]}
        />
      )}
      {room && falloff}
    </header>
  );

  const layout: SpineLayout = phone ? 'side' : band ? choices.layout : 'top';
  const shown = { bar, room, layout, falloff: choices.falloff } as const;
  return choices.source === 'home' ? <HomeSpines reader={reader} {...shown} /> : <LibrarySpines reader={reader} {...shown} />;
}

/** The slim bar's Options: a disclosure whose panel opens over the page; a tap outside or Escape closes it. */
function OptionsMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const el = menu.current;
      if (!el) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !el.contains(e.target as Node)) {
        el.open = false;
        if (e instanceof KeyboardEvent) el.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <details ref={menu} className="spine-page__menu" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="btn btn--small">
        <span aria-hidden="true">⚙️</span> {t.spineMenu}
      </summary>
      <div className="spine-page__menu-panel">{children}</div>
    </details>
  );
}

interface ShownProps {
  reader: Reader;
  bar: ReactNode;
  room: boolean;
  layout: SpineLayout;
  falloff: boolean;
}

function HomeSpines({ reader, ...shown }: ShownProps) {
  return <SpinePage source={useHomeSpines(reader)} label={strings.spines.rowLabel} {...shown} />;
}

function LibrarySpines({ reader, ...shown }: ShownProps) {
  return <SpinePage source={useLibrarySpines(reader)} label={strings.library.activeLabel} {...shown} />;
}

function SpinePage({ source, label, bar, room, layout, falloff }: Omit<ShownProps, 'reader'> & { source: SpineSource; label: string }) {
  const { loading, books, focusParts, coverCard, overlays } = source;
  /** The fallback's focus view: the book whose cover was tapped, and the cover. */
  const [focus, setFocus] = useState<{ key: string; from: HTMLElement } | null>(null);

  const body = loading ? <p className="muted">{strings.common.loading}</p> : books.length === 0 ? <p className="kid-lead">{t.spineEmpty}</p> : null;

  if (!room) {
    // No room for a row of spines and a panel: the page says so, and shows Covers.
    const focused = focus ? books.find((b) => b.key === focus.key) : undefined;
    const parts = focused ? focusParts(focused) : null;
    return (
      <main className="page page--kid page--wide page--books spine-page--covers" data-spine-fallback="covers">
        {bar}
        <p className="alert spine-page__fallback" role="status">
          {t.spineFallback}
        </p>
        {body ?? (
          <CoverShelf
            items={books}
            keyOf={(b) => b.key}
            coverOf={(b) => b.coverUrl}
            label={label}
            renderItem={(b, place) => coverCard(b, place, (from) => setFocus({ key: b.key, from }))}
          />
        )}
        {focused && parts && (
          <BookFocus
            title={focused.title}
            authors={focused.authors}
            coverUrl={focused.coverUrl}
            seed={focused.seed}
            chips={parts.chips}
            returnFocus={focus?.from}
            onClose={() => setFocus(null)}
          >
            {parts.actions}
          </BookFocus>
        )}
        {overlays}
      </main>
    );
  }

  return (
    <main className="spine-page">
      {bar}
      {body ?? <SpineShelf books={books} focusParts={focusParts} layout={layout} falloff={falloff} label={label} />}
      {overlays}
    </main>
  );
}
