import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Reader } from '../../data';
import { href } from '../../router';
import { strings } from '../../strings';
import { BookFocus } from '../../ui/BookFocus';
import { LANDSCAPE_BAND, PHONE_LANDSCAPE_BAND, useMediaQuery } from '../../ui/layoutBands';
import { Segmented } from '../../ui/Segmented';
import { CoverShelf } from './CoverShelf';
import { readBookTokens } from './book3dTokens';
import { SpineShelf, type SpineLayout, type SpineLook, type SpinePull } from './SpineShelf';
import { SPINE_ROOM_QUERY } from './spineLayout';
import { useHomeSpines, useLibrarySpines, type SpineSource } from './spineSources';
import { TwoTierShelf, type TierContent, type TierWire } from './TwoTierShelf';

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
  /** The selected book as a 3D book pulled out of the row, or in a panel by it. */
  look: SpineLook;
  /** The 3D book's shelf angle (degrees; null: the token's) and how it comes out. */
  angle: number | null;
  pull: SpinePull;
  /** The angled shelf's far fade (its depth shading), on by default: off to compare frame times. */
  farFade: boolean;
  /** Mine and the Library as two tiers one above the other, or one shelf at a time (Which books). */
  tiers: 'two' | 'one';
  /** How many books each side have their covers fetched ahead (null: the token's); a number also holds the 3D books drawn while the row moves. */
  neighbours: number | null;
  /** Each book a little different along the row. */
  variation: boolean;
  /** Flat spines, or every book on screen a real 3D box (an experiment; for this tab only, never a setting). */
  books: 'flat' | 'real';
}

const ANGLES = [0, 20, 30, 40] as const;
const NEIGHBOURS = [0, 1, 2, 3] as const;

const CHOICES_KEY = 'library-card:dev-spines';
const t = strings.dev;

function readChoices(): Choices {
  const fallback: Choices = { source: 'home', layout: 'top', falloff: true, look: 'book', angle: null, pull: 'slide', farFade: true, tiers: 'two', neighbours: null, variation: true, books: 'flat' };
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(CHOICES_KEY) ?? 'null') as Partial<Choices> | null;
    return {
      source: saved?.source === 'library' ? 'library' : fallback.source,
      layout: saved?.layout === 'side' ? 'side' : fallback.layout,
      falloff: saved?.falloff !== false,
      look: saved?.look === 'panel' ? 'panel' : fallback.look,
      angle: ANGLES.find((a) => a === saved?.angle) ?? null,
      pull: saved?.pull === 'tip' ? 'tip' : fallback.pull,
      farFade: saved?.farFade !== false,
      tiers: saved?.tiers === 'one' ? 'one' : fallback.tiers,
      neighbours: NEIGHBOURS.find((n) => n === saved?.neighbours) ?? null,
      variation: saved?.variation !== false,
      books: saved?.books === 'real' ? 'real' : fallback.books,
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
  const tiers = (
    <Segmented
      label={t.spineTiers}
      value={choices.tiers}
      onChange={(v) => choose({ tiers: v })}
      options={[
        { value: 'two', label: t.spineTiersTwo },
        { value: 'one', label: t.spineTiersOne },
      ]}
    />
  );
  // Two tiers show both: Which books only chooses the one shelf (and the Covers where spines don't fit).
  const two = room && choices.tiers === 'two';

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

  // Variation is the row's (both looks): its name beside On / Off, as Far fade's.
  const variationChoice = (
    <div className="spine-page__named">
      <span aria-hidden="true">{t.spineVariation}</span>
      <Segmented
        label={t.spineVariation}
        value={choices.variation ? 'on' : 'off'}
        onChange={(v) => choose({ variation: v === 'on' })}
        options={[
          { value: 'on', label: t.spineVariationOn },
          { value: 'off', label: t.spineVariationOff },
        ]}
      />
    </div>
  );

  const lookChoice = (
    <Segmented
      label={t.spineLook}
      value={choices.look}
      onChange={(look) => choose({ look })}
      options={[
        { value: 'book', label: t.spineLookBook },
        { value: 'panel', label: t.spineLookPanel },
      ]}
    />
  );

  // The token's angle and window (theme.css) until one is picked.
  const [tokenAngle] = useState(() => Math.abs(Math.round(readBookTokens().angle)));
  const [tokenWindow] = useState(() => Math.max(0, Math.min(3, Math.round(readBookTokens().window))));
  const bookChoices = choices.look === 'book' && (
    <>
      <Segmented
        label={t.spineAngle}
        value={String(choices.angle ?? tokenAngle)}
        onChange={(v) => choose({ angle: Number(v) })}
        options={[
          { value: '0', label: t.spineAngleFlat },
          { value: '20', label: t.spineAngle20 },
          { value: '30', label: t.spineAngle30 },
          { value: '40', label: t.spineAngle40 },
        ]}
      />
      <Segmented
        label={t.spinePull}
        value={choices.pull}
        onChange={(pull) => choose({ pull })}
        options={[
          { value: 'tip', label: t.spinePullTip },
          { value: 'slide', label: t.spinePullSlide },
        ]}
      />
      {/* On / Off say nothing alone: the group's name shows beside it (screen readers have it already). */}
      <div className="spine-page__named">
        <span aria-hidden="true">{t.spineFarFade}</span>
        <Segmented
          label={t.spineFarFade}
          value={choices.farFade ? 'on' : 'off'}
          onChange={(v) => choose({ farFade: v === 'on' })}
          options={[
            { value: 'on', label: t.spineFarFadeOn },
            { value: 'off', label: t.spineFarFadeOff },
          ]}
        />
      </div>
      <div className="spine-page__named">
        <span aria-hidden="true">{t.spineNeighbours}</span>
        <Segmented
          label={t.spineNeighboursLabel}
          value={String(choices.neighbours ?? tokenWindow)}
          onChange={(v) => choose({ neighbours: Number(v) })}
          options={NEIGHBOURS.map((n) => ({ value: String(n), label: String(n) }))}
        />
      </div>
      <div className="spine-page__named">
        <span aria-hidden="true">{t.spineBooks}</span>
        <Segmented
          label={t.spineBooks}
          value={choices.books}
          onChange={(books) => choose({ books })}
          options={[
            { value: 'flat', label: t.spineBooksFlat },
            { value: 'real', label: t.spineBooksReal },
          ]}
        />
      </div>
    </>
  );

  const bar = slim ? (
    <header className="spine-page__bar spine-page__bar--slim">
      <a href={href('/dev')} className="btn btn--small spine-page__back" aria-label={t.spineBack}>
        <span aria-hidden="true">←</span>
      </a>
      <h1 className="spine-page__title">{t.spineTitle}</h1>
      <OptionsMenu>
        {tiers}
        {!two && source}
        {lookChoice}
        {bookChoices}
        {falloff}
        {variationChoice}
      </OptionsMenu>
    </header>
  ) : (
    <header className="spine-page__bar">
      <a href={href('/dev')} className="btn btn--small back-link">
        <span aria-hidden="true">←</span> {t.spineBack}
      </a>
      <h1 className="spine-page__title">{t.spineTitle}</h1>
      {room && tiers}
      {!two && source}
      {room && lookChoice}
      {room && band && choices.look === 'panel' && (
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
      {room && bookChoices}
      {room && falloff}
      {room && variationChoice}
    </header>
  );

  // The 3D book: the same in every landscape size, the details in a slim column left of the row.
  const layout: SpineLayout = phone ? 'side' : band ? (choices.look === 'book' ? 'side' : choices.layout) : 'top';
  const shown = { bar, room, layout, look: choices.look, angle: choices.angle, pull: choices.pull, falloff: choices.falloff, farFade: choices.farFade, neighbours: choices.neighbours, variation: choices.variation, real: choices.books === 'real' } as const;
  if (two) return <TwoTierSpines reader={reader} {...shown} />;
  return choices.source === 'home' ? <HomeSpines reader={reader} {...shown} /> : <LibrarySpines reader={reader} {...shown} />;
}

/** The slim bar's Options: a disclosure whose panel opens over the page; a tap outside or Escape closes it. */
function OptionsMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // The panel ends above the screen's bottom edge (a phone on its side has little height): the
  // room below its top, which CSS caps it at, scrolling the rest.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const fit = () => el.style.setProperty('--spine-menu-room', `${Math.max(0, window.innerHeight - el.getBoundingClientRect().top)}px`);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);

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
      <div ref={panel} className="spine-page__menu-panel">
        {children}
      </div>
    </details>
  );
}

interface ShownProps {
  reader: Reader;
  bar: ReactNode;
  room: boolean;
  layout: SpineLayout;
  look: SpineLook;
  angle: number | null;
  pull: SpinePull;
  falloff: boolean;
  farFade: boolean;
  neighbours: number | null;
  variation: boolean;
  real: boolean;
}

function HomeSpines({ reader, ...shown }: ShownProps) {
  return <SpinePage source={useHomeSpines(reader)} label={strings.spines.rowLabel} {...shown} />;
}

function LibrarySpines({ reader, ...shown }: ShownProps) {
  return <SpinePage source={useLibrarySpines(reader)} label={strings.library.activeLabel} {...shown} />;
}

function SpinePage({ source, label, bar, room, layout, look, angle, pull, falloff, farFade, neighbours, variation, real }: Omit<ShownProps, 'reader'> & { source: SpineSource; label: string }) {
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
    <main className={`spine-page spine-page--${look}`}>
      {bar}
      {body ?? (
        <SpineShelf
          books={books}
          focusParts={focusParts}
          layout={layout}
          look={look}
          angle={angle}
          pull={pull}
          falloff={falloff}
          farFade={farFade}
          neighbours={neighbours}
          variation={variation}
          real={real}
          label={label}
        />
      )}
      {overlays}
    </main>
  );
}

/**
 * Both shelves as two tiers (TwoTierShelf): My Bookshelf below, the Library above, each loaded and
 * acted on as on its own (Mine: "I read this!"; the Library: I read this! / Renewed / Returned).
 */
function TwoTierSpines({ reader, bar, layout, look, angle, pull, falloff, farFade, neighbours, variation, real }: ShownProps) {
  const home = useHomeSpines(reader);
  const library = useLibrarySpines(reader);
  const tier = (source: SpineSource, name: string, label: string, empty: string): TierContent => ({
    name,
    count: source.books.length,
    render: (wire: TierWire) =>
      source.loading ? (
        <p className="muted">{strings.common.loading}</p>
      ) : source.books.length === 0 ? (
        <div className="spine-tiers__empty">
          <p className="kid-lead">{empty}</p>
        </div>
      ) : (
        <SpineShelf
          books={source.books}
          focusParts={source.focusParts}
          layout={layout}
          look={look}
          angle={angle}
          pull={pull}
          falloff={falloff}
          farFade={farFade}
          neighbours={neighbours}
          variation={variation}
          real={real}
          label={label}
          {...wire}
        />
      ),
  });
  return (
    <main className={`spine-page spine-page--${look}`}>
      {bar}
      <TwoTierShelf
        tiers={{
          mine: tier(home, t.spineTierMine, strings.spines.rowLabel, t.spineEmpty),
          library: tier(library, t.spineTierLibrary, strings.library.activeLabel, t.spineTierEmptyLibrary),
        }}
      />
      {home.overlays}
      {library.overlays}
    </main>
  );
}
