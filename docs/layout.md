# Layout bands and tokens

Shared breakpoints and layout tokens, so screens agree on when a layout changes and by how much.
Tokens live in `src/theme.css`; the band strings in `src/ui/layoutBands.ts`.

## Browser limits

The oldest browsers are Chrome / Edge 103 and Safari 15.4 (see CLAUDE.md, "Build"):

- Media queries in min/max form only (`max-height: 50rem`), never range syntax (`height <= 50rem`), which
  Chrome reads only from 104. `src/__tests__/cssFallbacks.test.ts` checks the production build.
- No container queries or container units (Chrome 105), no `:has()` (Chrome 105).
- `dvh` / `svh` / `lvh` only after a `vh` fallback or inside `@supports`. On Chrome 103 `vh` is the height
  with the browser's bars hidden: on the G Pad 716 px against the 620 px really showing in a Chrome tab.

## The landscape bands

| Band | Query (write it exactly so) | Who gets it |
|---|---|---|
| `LANDSCAPE_BAND` | `(orientation: landscape) and (max-height: 50rem)` | A short screen on its side: the G Pad in Chrome (1280×620) or installed (about 1280×720), an iPad in landscape (1180×740 and the like), every phone on its side. |
| `PHONE_LANDSCAPE_BAND` | `(orientation: landscape) and (max-height: 30rem)` | A phone on its side (390 px tall and less). It lies inside `LANDSCAPE_BAND`, so its rules go after the band's and only override them. |

- Decide by **orientation and a short height**, not by width: on these screens height is what runs out, and a
  layout that moves things to the side spends width. A desktop window (900 px tall or more) and every portrait
  screen keep the portrait layout.
- **Stylesheets write the strings out in full** (CSS can't import them). `src/__tests__/layoutBands.test.ts`
  fails if any `orientation` media query under `src/` is not exactly one of the two.
- **Scripts** that need the band use `useMediaQuery(LANDSCAPE_BAND)` from `src/ui/layoutBands.ts`, so the
  script and the CSS switch together (the Bookstack's sheet does).
- The G Pad is 1280×800 CSS px (dpr 1.5). It is 960 px wide only if its Display size setting is raised: check
  layouts at 960×600 and 960×560 too.

## Tokens

| Token | Value | Used for |
|---|---|---|
| `--content-max` | 40rem | Kid pages' column. |
| `--content-max-wide` | 64rem | Wide pages (the journey gallery) and the Bookstack in portrait; the Bookstack drops it in `LANDSCAPE_BAND`. |
| `--content-max-landscape` | 80rem | The width a screen laid out for `LANDSCAPE_BAND` may use there: the books screens, through `--content-max-books`. `--content-max` stays 40rem: single-column pages, forms and sheets don't stretch. |
| `--content-max-books` | 64rem (`--content-max-wide`), `--content-max-landscape` in `LANDSCAPE_BAND` | My Bookshelf and Library Books (`.page--books`): a tablet on its side uses its width, so the cover shelf gets more covers per row (8 at 1280×620 since 1.40.0; 7 in 1.39.0, 6 before). |
| `--stack-rail-width` | 20rem | The Bookstack's rail in `LANDSCAPE_BAND` on a tablet: the header, the count, the filters (All time \| Year \| Month on one row), the stack switcher and the book sheet. |
| `--stack-rail-width-compact` | 16.5rem | The same rail in `PHONE_LANDSCAPE_BAND`: still Back, the mode button and the sound button on one row, the filters one under another. |
| `--stack-switch-width` | 16rem | The Bookstack's stack switcher's least width over the pile (portrait), so its arrows stay put. |
| `--back-fab-size` / `--back-fab-inset` | 3.5rem (`--tap-target`) / 1rem (`--space-4`) | The round Back button (`BackFab`, `.back-fab`): fixed in the top-left corner, as far in as the page's padding (more on a notched screen). The journey screen since 1.38.0. |
| `--paper-hop-height` | 4.5rem | "Hop!" on a paper journey (`.paper-hop`): fixed in the bottom right corner, clear of the safe areas (docs/journeys.md, "Saved hops"). |
| `--segmented-height` / `--segmented-height-compact` | 3rem / 2.75rem | Segmented rows; compact in the phone rail. |
| `--scanner-max-height` | 70vh, 55svh in `LANDSCAPE_BAND`, 50svh in `PHONE_LANDSCAPE_BAND` | The reader card scanner on the splash. Every other camera is in the scan sheet, sized by the room it has. |
| `--tap-target` / `--tap-target-lg` | 3.5rem / 4.5rem | Kid tap targets (56 px at least). |
| `--shelf-columns` | 3 | Covers per row on the cover shelf upright (all sizes, phones too). |
| `--shelf-cover-height` | 12.375rem (198 px) in `LANDSCAPE_BAND`, 9rem in `PHONE_LANDSCAPE_BAND` | The cover shelf's row height in the bands: as many covers as fit at that height (8 per row and 2 rows at 1280×620). |
| `--shelf-gap` / `--shelf-row-gap` | 1rem / 1.5rem (`--space-4` / `--space-5`) | Between covers / between a plank and the covers of the row under it. |
| `--shelf-board-height` / `--shelf-board-overhang` / `--shelf-board-radius` | 0.75rem / 0.5rem / 0.1875rem | The plank under each row: its thickness, how far it reaches past the row on each side, its corners. |
| `--shelf-board-top` / `--shelf-board-bottom` / `--shelf-board-highlight` / `--shelf-board-shadow` | light cream, dark wood (colour tokens, light and dark) | The plank's gradient, its top highlight and the shadow under it. |
| `--shelf-cover-shadow` / `--shelf-cover-radius` | (colour token) / 0.25rem | A cover's contact shadow on the plank, its corners. |
| `--shelf-set-step` / `--shelf-set-edge-1` / `--shelf-set-edge-2` | 0.3125rem / (colour tokens) | A collection's box-set look: two layers behind its cover, each a step up and to the right. |

A layout value a screen needs and doesn't find here goes into `src/theme.css` first, then gets used from there.

## The books header (My Bookshelf, Library Books)

Paper since 1.73.0 (`src/ui/paperScreen.css`): a sky with sun and clouds fixed behind the page
(`.page--sky`, dark laid over it at night), the title, search and filters on cut tags, Back and Covers / List on
paper discs. The tags' pictures are the stand-ins (`src/ui/standins`); their clear margins overlap.

- **A phone**: Back, the title and Covers / List in one row, "Find a book" under it, then the filters (Library
  Books: Mine / My house, then Scan a book and Scan to return). The search sticks to the top on its own. Up to
  21.5rem wide (a very small phone, or large text) the title has a row of its own.
- **From 40rem wide, two slim rows** (about 150 px). Row 1, `.books-bar`: Back, the title, "Find a book" filling
  the rest, Covers / List; the row sticks as the books scroll. Row 2, `.books-tools`: the filters and scan buttons.
- Nothing is behind what sticks: the books pass under the tags, and can be pressed between them.
- Every control is at least 56 px each way. Covers / List is one button that shows the other view.

## Covers / List and the book focus view (1.39.0)

**The view choice** (`src/books/bookView.ts`, the toggle `BookViewToggle.tsx`): My Bookshelf and Library Books
show **Covers** (the default) or **List**, per screen and per reader on this device. The type is
`'covers' | 'spines' | 'list'`; only Covers and List can be picked (`BOOK_VIEWS`): Spines is a later prototype and
a stored `spines` reads as the default. A value stored before 1.39.0 still works: `grid` reads as Covers (it was
the default, so it was never actually written) and `list` stays List. The default is never stored. The
grown-up screens keep their Grid / List (`src/lib/viewChoice.ts`, `grownups/views.ts`) on the same generic
`readStoredView` / `useStoredView`.

**Covers** (`CoverCard.tsx`, on the cover shelf since 1.40.0: next section): each book is its whole cover and nothing else to press, one button that opens the
book's focus view. On the cover: its read state (`ReadState`: ✓, ✓ ×N, ⏳ while a read waits for a grown-up)
and, in Library Books' My house, the borrower's avatar; under it a library book's due chip. Its spoken name is
the title, the read state and the borrower. A collection still opens its set sheet; **List is unchanged**, with
every button in the row.

**List rows** (`BookRow` in `src/books/BookList.tsx`, `.book-row` in `base.css`; Library Books' `LoanRow` and
the sets' `SetRow` use it): the cover, the title, author and chips, then the read button (and on the reader's
own loans Renewed and Returned as two 56 px icon buttons, kept together in `.book-row__icons`). Since 1.41.1 the
row wraps by its own room, not by a viewport width: while the title keeps `--list-info-min` (9rem) everything is
on one line; past that the buttons take a line of their own under the cover and title, full width, and where
even that line is too narrow for the read button and the two icons, the icons go under it at the row's end. The
title wraps at words (two lines at most), chips wrap as whole chips. Before, the row stacked only under 26rem,
so on a phone just wider (430 px) a loan's three buttons left the title a few pixels. Large text moves the wrap
with it (the tokens are rem). On the tablet emulator: one line from 667×375 up (unchanged from 1.40.0 at
844×390, 800×1100 and 1280×620), buttons under the title at 320–430 px wide upright, the icons on a third line at
320 px.

**The book focus view** (`src/ui/BookFocus.tsx`, beside `Sheet.tsx`; pure parts in `src/books/bookFocus.ts`):

- A modal dialog over the whole screen (`showModal`: focus stays inside, the page under it is inert). The card
  rises from below the screen (`book-focus-rise`, a `from`-only keyframe, so the resting style is the finished
  one) and appears at once with reduced motion. It is labelled by its title, which shows whole (wrapping
  anywhere, never cut); its text scrolls in the rare case it can't fit.
- **Upright**: the cover on top, at most `--focus-cover-width` wide and clear of the ✕, shrinking to leave room,
  then the title, author, chips and buttons, in a card at most `--focus-card-width` wide. **In
  `LANDSCAPE_BAND`**: the cover is the card's full height on the left, the details column
  (`--focus-info-width`, narrower in `PHONE_LANDSCAPE_BAND`) beside it.
- **Buttons**: My Bookshelf has the read button; Library Books has the read button, then Renewed and Returned
  on the reader's own current loans. Every button is a 56 px kid target. The read button is `ReadButton` with the
  same `useReadAction` (so "⏳ Waiting for a grown-up" shows here too); its read sheet opens as a second dialog
  over the view. Returned closes the view first, so the toast with Undo shows on the page.
- **Chips**: the read state, a library book's due chip (`DueChip`) and, in My house, the borrower.
- **Closing**: the ✕ (56 px), a tap outside the card, Escape, the browser's Back, or a swipe down on the card
  (past `FOCUS_SWIPE_DISTANCE` or a third of the card, or a flick, as the Bookstack's sheet; otherwise it
  settles back). Focus goes back to the cover that opened it.
- **Back** closes only the topmost dialog: the view keeps a history entry while open (like the Bookstack's
  book sheet); when Back leaves it while a dialog opened over the view (the read sheet) is on top, that dialog
  gets a `cancel` (as for Escape) and the view's entry is put back (`focusBackStep`).
- **Presses** are ignored for 300 ms after it opens (`pressGuard.ts`), so a quick second tap on the cover can't
  land on "I read this!", which upright sits where the cover was.
- **A sharper cover**: the shelf's Open Library `-M` cover (cached) shows at once and the `-L` copy fades in over
  it once loaded (`--duration-crossfade`; `largerCoverUrl`); a photo cover is already full size.
- Measured on the tablet emulator (Chrome 103), a library book with three 56 px buttons (card / details
  column): 728×588 / 288 wide at 1280×620, 688×528 at 960×560, 521×358 / 256 at 844×390, 480×792 at 800×1100
  and 600×960, 358×716 at 390×760; all on screen. A cover is up to 360×540 at 1280×620. Library Books' cards,
  covers only now, are about 300 px tall: 5 fully on the first screen at 1280×620 and 960×560 (was 0).

## A child's home (1.72.0)

`Hub.tsx` and `hub.css`: one picture, laid out in the mock-ups' own numbers (docs/journeys.md, "Home"). `--g` is one of the
drawing's px on this screen, so everything in it, words too, grows and shrinks together, and nothing scrolls. Each
part has `--x --y --w --h`, and `--size` for its words.

- Upright: the 390 x 844 drawing. Shorter than 47rem, the hero is smaller and beside the greeting.
- Wide (`min-aspect-ratio: 101/100`): 1280 x 620; on a squarer tablet the hero grows into the extra sky.
- `PHONE_LANDSCAPE_BAND`: 844 x 390, one row, with tags as big as upright.
- With the browser's text made much larger (a screen under 21.5rem wide, or under 45 x 19.5rem), the same places follow
  one another down a page that scrolls.

The ground stands on the foot of the screen and the sky takes what's left. `--screen-h` is `vh`, then `svh` where it's known.

## The children's paper look (1.71.0)

`:root[data-look='kids']` at the end of `theme.css`: cream pieces with a small hard shadow, brown ink, one
blue, Nunito first. By night the pieces are the dark colours at the top of the file. `.page--wall` is the
paper wall behind the gallery and the Bookstack's header; the opening screen, its card scanner, the bookshelf and
Library Books have the sky (`.page--sky`).
`PaperIcon` (`ui/Icon.tsx`) draws an icon of the one set (`ui/icons.ts`) cut from paper; reader faces stay emoji.
The covers' cream edges and the planks are tokens (`--shelf-cover-shadow`, `--shelf-board-*`).

## The journey screen (1.38.0)

docs/journeys.md, "The screen". In `LANDSCAPE_BAND` the page is a grid: a sticky side column
(`--stack-rail-width`, `--stack-rail-width-compact` in `PHONE_LANDSCAPE_BAND`) under the Back button with the
title, books to go and Change journey, and the track in the rest, up to `--content-max-landscape` wide. Its
rules are written `.page.journey-page`: `journeys.css` loads before `base.css`, whose `.page` would otherwise
keep the 40rem column.

## Sheets, toasts and the top layer (1.38.1)

Every sheet and celebration opens with `showModal()`: the dialog goes in the top layer, above anything on
the page whatever its z-index, and everything outside it is inert.

- **`openModal(dialog)`** (`src/ui/topLayer.ts`, 1.50.2) is how every dialog opens. It remembers the order, so
  `topModal()` is the one opened last, not the last in the page: a book's focus view opened again under a
  celebration covers it, and a toast put in the celebration couldn't be seen or tapped.
- **Toasts** show inside the topmost open modal dialog (`topModal`, `src/ui/topLayer.ts`), as confetti does,
  so Undo can be tapped after a read made in a sheet (a collection's set sheet). With no dialog open they show on
  the page as before. While a toast shows it follows the dialogs: when its sheet closes it moves back to the
  page. A new region is empty for one frame so screen readers hear the toast.
- **How long a toast stays** (1.50.2) is one rule in `src/ui/toastTimer.ts`, apart from React, so moving between the
  page and a dialog can't restart it: 4 s, or 8 s with a button (`--duration-toast`, `--duration-toast-action`;
  `TOAST_TIMING` is the same). It waits while the toast is pressed, has keyboard focus or the page is hidden. ✕
  or a swipe sideways or down closes it; neither runs an action. A new toast replaces the one showing.
- **Where a toast sits**: in `.toast-region`, the screen inside its safe areas. Anything pinned at the bottom that
  a toast mustn't cover is marked `data-toast-clear` (a sheet's footer, the grown-ups' bottom tabs, a
  celebration's Next, `"if-room"`: only where the toast fits above it): the toast starts above it, and above a soft keyboard (`toastLift`, `src/ui/toastPlace.ts`).
  The message wraps, with its buttons beside it or, without `--toast-text-min` left for it, under it. Only when it
  is taller than the screen does the message scroll.
- **The dim backdrop** is `--color-backdrop`, declared on `::backdrop` itself in both themes (`theme.css`):
  `::backdrop` inherits nothing from `:root` on Chrome 103 and Safari 15.4 (Chrome inherits from 122), so
  a token on `:root` left every sheet with no dim there. A backdrop token goes on `::backdrop`, never `:root`.
- **Focus the app moves itself** (1.39.1, `src/ui/quietFocus.ts`) shows the focus ring only after a key press.
  Safari on iPhone and iPad drew the orange ring on the ✕ a sheet focuses as it opens after a tap (a tapped
  button there doesn't take the focus, so Safari treats the move as keyboard focus). The focus still moves:
  `showModal()` focuses the first control, and `quietDialogStart()` marks it `data-quiet-focus` unless the
  last input was a key press; `focusQuietly()` does the same for the other moves (a celebration's button, a
  menu's first item, the cover a view closes back to, the Bookstack after its overview, the stack sheet's
  bar). `base.css` draws no ring on a marked element; the mark goes when it loses the focus or at the next key
  press, so Tab and the arrows show the ring as before. Any new code that moves the focus uses these.

## The scan sheet

`src/scan/ScanSheet.tsx`, `scanSheet.css`. Every scan happens in one sheet, apart from a reader's card on the
splash (`Splash.tsx`, `CardScanner`). It has a **camera slot** and an **info side** (hint, result, other ways in,
typed ISBN) with the main actions pinned under it.

```
LANDSCAPE_BAND                          elsewhere
┌───────────────────────────────┐       ┌──────────────────┐
│ Scan to add                 ✕ │       │ Scan to add    ✕ │
│ ┌──────────┐ │ hint, result   │       │ ┌──────────────┐ │
│ │  camera  │ │ (scrolls)      │       │ │    camera    │ │
│ │          │ │ ───────────────│       │ └──────────────┘ │
│ └──────────┘ │ [Add] [Another]│       │ hint, result     │
└───────────────────────────────┘       │ [Add] [Another]  │
                                        └──────────────────┘
```

- **The camera is sized by the room left, never by `vh`** (Chrome 103's is taller than the screen, and it says
  nothing about what sits above). The sheet is always as tall as a sheet may be, and the camera takes a fixed
  share: half the width and the body's whole height in the band, 11/20 of the body's height elsewhere. The info
  side and its actions share one box, so nothing in them moves the camera: it is the same size while it starts,
  scans, fails and after a scan (then the slot says "Camera off").
- **In the band the camera is on the left**, where a phone's own camera is when its top is turned to the left.
  Header and body keep clear of the cutout there (`env(safe-area-inset-left/right)`).
- Only the info side scrolls. Hint, switch camera and ✕ keep their places. With a soft keyboard open and very
  little height left the camera hides and the sheet scrolls as one.
- **`camera`** is a scanner, `'off'`, or `null` for a step without one (a plain sheet, the same dialog): the
  borrow and join sheets go through their steps without closing.
- **Over a form** it is mounted beside the form's `Sheet`, never in its body (`ScanOneSheet` for one barcode,
  `BookFinderSheet` for a book), so typed fields stay. A sheet opened over it (add a book by hand) stops the camera.
- **Back** closes only the top sheet: `useBackClose` (`src/ui/useBackClose.ts`), the book focus view's history
  entry, shared.

## Covers on shelves (1.40.0)

The Covers view of My Bookshelf and Library Books is a **cover shelf** (`src/books/shelf/CoverShelf.tsx`, pure
parts in `shelfLayout.ts`; List is unchanged).

- **Since 1.73.0** the children's shelf is paper: the plank is a picture (`--standin-plank`, a longer one from
  40rem), covers are 102 x 161 on a 390 px phone with rows 198 apart, and the read tick stands on a disc at a
  cover's bottom right (top right on a loan, whose due chip has the foot, on two lines if need be). The gradient
  plank below is still the spine shelf prototype's.
- **The look**: each row of covers stands on a plank, CSS only (a gradient between `--shelf-board-top` and
  `--shelf-board-bottom`, a faint top highlight, a soft shadow under it; light cream in light mode, dark wood in
  dark mode). The plank reaches `--shelf-board-overhang` past the row on each side. Covers keep their shape, are
  bottom-aligned on the plank (all on one line), as tall as the row unless the cell's width caps them, and cast a
  soft contact shadow. No titles: a cover's name is its alt text and the button's spoken name; the title shows in
  the focus view, and on a book without a cover (its title card).
- **Per row**: 3 covers upright at every size (`--shelf-columns`); in the bands as many as fit at
  `--shelf-cover-height`. A hidden probe (`.cover-shelf__probe`) turns the tokens into pixels, and the columns
  and each cover's box are worked out from those (`shelfColumns`, `coverBox`). The covers themselves are the
  56 px kid targets.
- **A collection** stands like a box set (`ShelfSet` in `KidsSet.tsx`): its cover with two layers behind it, the
  Set badge, and its progress (🔒 n / m, 🏆 when done) under it. It still opens the set sheet.
- **Library Books** uses the same shelf: a loan card is the cover with its read state, the borrower's avatar in My
  house, and the due chip under it.
- **Rows near the screen only**: over `VIRTUALISE_OVER` (60) books only the rows within `SHELF_OVERSCAN_PX`
  (800 px) of the screen are on the page, the rest are the shelf's top and bottom padding. Every row is one
  height, so that is arithmetic (`shelfWindow`, like List's `listWindow.ts`). Not `content-visibility`: it made
  scrolling worse, and Safari 15.4 lacks it. The window is worked out again on scroll, resize and after every
  change of the books (a search, a filter).
- **Instant covers**: until its picture is there a cover shows the colour the Bookstack stored for it
  (`cachedCoverLook` in `src/staircase/coverCache.ts`, read-only: the shelf never reads pixels; the pixel-read
  lint rule and `pixelGuard.test.ts` cover `src/books/shelf` too), else one of the placeholder tones, and the
  shape the Bookstack stored, else 2:3, so nothing jumps. The first `EAGER_ROWS` (2) rows load at once, the rest
  lazily; the covers of the next rows are fetched ahead, nearest first in the direction of travel
  (`preloadRows`, up to `PRELOAD_ROWS` past the window, 4 at a time: `coverPreload.ts`). A picture fades in over
  `--duration-crossfade` (160 ms), or shows at once if it was already loaded; at once with reduced motion.
- **The service worker's `book-covers` cache** keeps up to 1,200 covers (was 300; `vite.config.ts`). Open Library
  covers are opaque responses, which Chrome counts at a padded size, so the cache also has `purgeOnQuotaError`.
- Measured on the tablet emulator (Chrome 103), rows / covers fully on the first screen of My Bookshelf, 1.39.0
  → 1.40.0: 1 / 7 → 2 / 16 at 1280×620, 1 / 5 → 1 / 6 at 960×560, 0 / 0 → 1 / 7 at 844×390, 2 / 8 → 2 / 6 at
  800×1100 (3 bigger covers per row), 2 / 6 → 2 / 6 at 600×960, 1 / 2 → 1 / 3 at 390×760.

## Spine shelf (prototype, #/dev/shelf)

A prototype only, behind the developer tools' gate (the developer tools page, "Open the spine shelf"); My Bookshelf and
Library Books don't use it yet. All of it is in `src/books/shelf/` (`SpineShelfPage.tsx`, `SpineShelf.tsx`,
`SpineRow.tsx`, `spineSources.tsx`, `spineShelf.css`, pure parts in `spineLayout.ts`). The pixel-read lint rule and
`pixelGuard.test.ts` already cover that folder.

- **The row**: one row of spines on the cover shelf's plank (the `--shelf-board-*` tokens) along the bottom. It
  scrolls sideways and has an end (no wrap-around). The book in the middle is the selected one: it rises and grows
  (`--spine-raise`, `--spine-grow`; 1.43.0 made the rise 1.6–1.8 times 1.42.0's), and the 3 spines each side less
  and less (`falloffWeight`). Its neighbours move aside so that `--spine-select-gap` (6 px on tablets, 4 px on a
  phone on its side; the Bookstack's gap round its eye-line book is far bigger) shows between them and it, past
  both spines' growth (`gapPush`). The nearest neighbour takes the whole push and the next `GAP_FADE` (5) a share
  each, fading out (`gapShare`), so it never slides over the one beyond; the gap opens over the Bookstack's ramp
  (`GAP_RAMP`, a smoothstep), so with Rise it travels with the row. With Still (the rise on the selected spine
  alone) the rise and gap ease in and out as the selection changes (`--duration-spine-settle`, `--ease-glide`: about
  the camera's ease as a CSS curve). The row leaves headroom for the raised spine.
- **Coming to rest is the Bookstack camera's** (1.43.0; `camera.ts`): the finger and the browser's own fling
  move the row; `SETTLE_MS` (120 ms) after the last scroll event (no `scrollend` on Chrome 103 or Safari 15.4) it
  glides onto the nearest spine a frame at a time with the camera's ease (`glideStep`: `easeStep`, `EASE_MS`
  110 ms, steps of at most 50 ms), landing exactly on it, and that book is selected. A touch, a mouse button or
  the wheel stops a glide (the row stays under the finger); let go, it settles again. **No CSS scroll snap**:
  with `x mandatory`, a scroll position set from script went straight back to a spine (Chrome 103: twelve frames
  of +3 px read back 0, 0, … 42), and it would end every fling with the browser's own snap curve, never the
  camera's. Without the snap, a book returned or added moves the spines under the middle, so the row centres the
  selected book again itself.
- **The rise and the gap are on the spine's inner box** (`.spine__book`), never on `.spine`, whose box never
  changes (under the old snap, Chrome 103 snapped the row again whenever a snap target's box changed, so a
  transform on it pulled the row back after every fling).
- **Slow frames**: the books within `LAYER_REACH` (16) of the middle are layers (`will-change: transform`) while
  the rise follows the row. Without that, Chrome redrew each rising spine at every new size (frames of 100–200 ms
  on the tablet emulator during a fling). Making all 500 spines layers was smooth too, but costs 500 layers.
- **Selection**: a scroll handler finds the spine in the middle by binary search over the measured centres
  (`nearestIndex`; the falloff follows `fractionalIndex` while moving). The row selects the nearest spine when it
  settles. A tap on a spine, and the arrow keys (Home, End), select at once and glide to a worked-out position
  (`scrollLeftFor`, the same glide; a key held down moves the glide's target). The row is a listbox with
  `aria-activedescendant`; a polite live region says the title. Reduced motion: no glide (the row jumps), no rise
  while moving, the rise and gap at once.
- **A spine**: as thick as the Bookstack's pile makes the book (`bookThickness`), 84–100 % of `--spine-height` by
  ISBN (`spineHeightScale`). **The Bookstack's colours** (1.43.0; `staircase/spineFill.ts`, `bookSpineFill`,
  shared with its overview): the cover colour the Bookstack stored (`cachedCoverLook`, through
  `coverColour.spineColours`), else the ISBN's hue (`spineHue`) at `--book-spine-saturation` /
  `--book-spine-lightness`; its shade across the book's thickness (`--color-book-shade` from 55 %) and its ink
  (`--color-on-book`), the same in both themes. The shelf asks for the readable form: white on the pile's
  yellows and greens is only about 3.8:1, so those hues are darkened until the title reaches 4.5:1 (the pile
  itself still draws them as they are). Not the Bookstack's reader band: it says which reader read a book, and the
  shelf is one reader's books (the ✓ already says it). The title runs down the spine (`vertical-rl`: Chinese
  upright, Latin turned), one line with an ellipsis. A read book has a ✓, a book waiting for a grown-up ⏳. A
  collection is a slipcase 2–4 books wide with the Set badge and its progress.
- **Above the row**: the selected book's cover (colour first, -M at once if it's loaded, then -L faded in;
  neighbours fetched ahead, nearest first), and `BookFocusInfo` with the same chips and buttons as the focus view
  (`useReadAction`/`ReadButton`; in Library Books also Renewed / Returned through `useLoanActions`). The cover is
  as big as its room allows at its own shape (`ShelfCover` tells the panel the shape, `--spine-focus-aspect`): in
  the landscape band's panel on top its room is as wide as the cover, not a fixed 2:3 (1.43.0).
- **Two layouts in the landscape band**: the panel on top (cover and words side by side, the row under it) or the
  panel in a left column (`--spine-side-width`) with the row filling the right. Portrait has the panel on top.
- **A phone on its side** (`PHONE_LANDSCAPE_BAND`, 1.42.0): designed for about 330 px of height (Safari's toolbar
  takes about 50 px of the screen) as well as the installed app's full height. The panel is always on the left, an
  18rem column (`--spine-side-width` in the band) the page's full height: the buttons along its bottom (the read
  button full width, Renewed / Returned side by side, 56 px each, labelled), and above them the cover, as big as
  the room left allows (1.43.0; before, a 6rem cover with empty space under it). It goes beside the title
  (`--text-md`), author and chips, which keep `--spine-focus-text-min` (9rem) and scroll in the rare case they
  can't fit, or above them, standing on the buttons, whichever gives the bigger cover (`coverPlace`; the panel's
  `data-cover-place`): above with one row of buttons, beside with a Library book's two rows. At 844×390 the cover
  went from 96×125 to 188×246 (a Library book's from 96×95 to 151×150). Right of it the
  developer bar is one slim row (Back as a 44 px icon, the title, an **Options** menu holding Which books and
  Rise / Still; it closes on a tap outside or Escape), and under it the row stands on the bottom with whatever
  height is left, at most the band's `--spine-height` (15rem) grown and raised. Spines are narrower
  (`--spine-width` 2.5rem), rise less (`--spine-raise` 0.875rem, `--spine-grow` 0.105); the title along a spine is
  `--spine-title-size` (14 px, as on tablets: the spines are tall enough). The page is a two-column grid there
  (`.spine-shelf` and `.book-focus__info` are `display: contents`); the safe-area insets pad it, so a notch on
  either side stays clear. On the tablet emulator nothing scrolls the page at 844×390, 932×430, 667×375,
  740×360, 844×340 or 667×320, and the read sheet fits at 667×320 (its 72 px choices and Back on screen). The
  tablet sizes are unchanged from 1.41.0 to the pixel.
- **The 3D book** (the developer bar's **3D book** / **Panel** switch, 3D book the default; 1.44.0 prototype,
  angled shelf and two-stage pull-out in 1.45.0): no cover beside the row. **The shelf is angled, not the book**:
  `.spine-row` holds the camera and is one 3D space; its scroller,
  its plank and the 3D books' layer (`.spine-row__layer`, a sibling of the scroller, never inside it) are each
  turned `--spine-shelf-angle` (−30°) about the row's middle, where the selected spine stands, so the row recedes
  to the left and the front covers face the reader a little. The camera is `--spine-shelf-perspective` (140rem)
  away, its eye `--spine-shelf-eye` (20 %) of the row's height from its top. The developer bar's **Shelf angle**
  (Flat / 20° / 30° / 40°) overrides the angle for the page. Scrolling, the glide, the binary-search selection and
  tap-to-centre all work in the row's own coordinates; the browser hit-tests the turned spines itself. The book is
  one CSS 3D box (`SpineBook3D.tsx`; `book3d.ts` has the geometry, unit-tested): its spine the flat spine's own
  face (`SpineFace`), its front cover the shelf's `ShelfCover` (colour at once, -M, then -L faded; a cover without
  CORS is fine, CSS only draws it), its top and fore-edge the Bookstack's page lines, its back the spine's colour;
  its thickness and height the flat spine's, its depth the cover's shape (`bookDepth`). It stands in a follow box
  (`.book3d-follow`) that copies its flat spine's rise, growth and push every time the row writes them
  (`followSpines`, from `SpineRow`'s `onLift`), so it is never wider than its flat spine. Its own motion is inside
  that box, two elements with their own timing: **the slide** (outer: straight towards the reader, out of the row's
  plane, `--spine-book-pull` 1 = just clear of the row, over `--duration-spine-slide` 380 ms) and **the tip** (inner:
  about its foot, the bottom edge on the spine's side, its top towards the reader, `--spine-book-tilt` 25°, over
  `--duration-spine-tip` 320 ms), which starts once `1 − --spine-book-overlap` (0.35) of the slide has gone; both on
  `--ease-glide`. Neither changes its extent along the row, so it never leaves its own slot (checked every frame on
  the tablet emulator at five sizes: within 0.35 px of its flat spine); while part of it is still in the shelf its
  neighbours hide that part, as a real shelf's would. Where the camera would show it above the row or below the
  screen it is lifted off the plank, then made smaller about its foot (`fitOut`). **Only the selected book is out
  at rest** (1.50.1, `RowBooks.tsx`): every other book is its plain flat spine, and exactly one 3D book is drawn.
  How far out a book is is one number, its weight (0–1): the way out (the slide, then the tip, as above) is played
  at that point along it (`pullStages`, `pulledPose`), and going back is the same way backwards (the tip back first,
  then the slide in). **While the row moves** (a finger, a glide, a fling, held keys) the weight follows the row's
  position (`SpineRow`'s `position()`, never a glide's target), with the gap's own curve the other way round
  (`pullWeight`: 1 − the `GAP_RAMP` smoothstep, so 1 within 0.3 of a spine of the middle and 0 a spine away or
  more): the books either side of the middle come out and go back as they pass it, at most two at once
  (`motionPulls`). Once the row comes to rest the selected book is at 1 and every other at 0. A book at weight 0
  hides its 3D copy (`visibility: hidden`) and shows its flat spine in the same frame, where the 3D one was (within
  1 px on the tablet emulator; a book set back by the variation up to 3 px at its foot, since the flat row can only
  show its depth as a shift along the row, and a 3D copy moved along the row instead would reach into its
  neighbour); a flat spine with a 3D book over it is hidden (`setAway`, opacity 0, written
  by the row, not React: no double book). Faces other than the spine show as far as the book is out
  (`--book3d-faces`), since on the angled shelf the cover would otherwise show at once above shorter neighbours,
  and the shadow on the plank with them. With **Still** (no rise as the row moves) and on the slowest step of the
  slow-device cap the books don't follow the row: the selected one comes out on its own clock once the row is at
  rest (with Still, after the rise has eased in), and goes back the same way. A book arriving for the focus view, or
  a shape change, goes through the same weights (`outNow`, `park`). **Developer bar: How the book comes out** (Tilt
  only / Slide then tilt) compares the motions: Tilt only tips it in place, without the slide. The book takes no touch
  itself, so a swipe or a fling that starts on it moves the row; a tap on it is hit-tested by the row (its faces, for
  that moment) and opens it instead of gliding to the spine under it. The 3D book is `aria-hidden`; the listbox stays
  the control.
- **Tap to open** (the 3D book, a tap on the selected spine at rest, Enter or Space on the row): the focus view
  (`BookFocus` with its `cover`, `stage`, `className` and `cardStyle` props) opens with its card hidden and a copy of
  the 3D book in the dialog, in a frame at the row's place with the row's camera (`flightFromRow`: exactly the row's
  book). It flies to the view's cover (`flightExpanded`: the shelf's turn undone, the book turned a quarter so the
  cover lies square in the screen's plane and grown to the cover's height) over `--duration-spine-expand` (480 ms)
  while the dim fades in: the move first, its turn `--spine-book-turn-lag` (0.25) of that later, so it is out of the
  row before it turns (`flightBackZ`, unit-tested). Then the card fades in round it and the flat cover in the card
  takes over (sharp). Closing (✕, Back, Escape, a swipe down, a tap outside) plays it backwards from where the cover
  is (after a swipe, where the finger left it), turning back first. Reduced motion: no 3D book and no angle (a flat
  row); a tap on the selected spine opens the focus view, which fades in. In every landscape size the words stand in a slim column left of
  the row, no cover (`--spine-info-width`: 14rem on tablets, 11.5rem on phones), "I read this!" (and Renewed /
  Returned) one tap away; the freed width is the row's. Upright, the words stand above the row.
- **The preload window** (1.49.0; 1.50.1: neighbours no longer come out): the covers of `--spine-window` (2)
  books each side of the selected one, and 4 more past them (`PRELOAD_PAST_WINDOW`), are fetched ahead, nearest
  first, so a book coming out has its cover at once; no image is kept once fetched. The developer bar's
  **Preload** 0–3 overrides the token. Only the selected book loads the sharper `-L` copy. The row keeps
  neighbouring books apart however they rise (`spacedMoves`, at least a quarter of the row's gap), and a 3D book
  is never wider than its flat book, so no two 3D books meet as they come and go (proved frame by frame on the
  tablet emulator, and in `coverWindow.test.ts`). A tap on a neighbour selects it; the next tap opens it. On a
  slow device (the Bookstack's frame budget: a second of motion over `SLOW_FRAME_MS`) the books drawn while the
  row moves step down, 2 → 1 (the nearest only, its curve over half a spine) → 0 (the selected one comes out once
  at rest), unless the bar has picked a Preload number. (1.47.0 drew the pages along each flat spine's top; that
  cue is gone in 1.50.1: the plank, wall, shadows and far fade stay.)
- **Real 3D row** (an experiment, off by default: the developer bar's **Books**, Flat spines / Real 3D, kept for
  the tab only, never a setting): every book on screen and `--spine-real-buffer` (4) more each side is a real
  CSS 3D box in the row's 3D space (`RowBooks` with `real`; `SpineRow`'s `onScreen()` says which books are on
  screen through the turn and the camera, walking out from the middle while the books are in order on screen),
  drawing only the faces the camera can see: the spine, the top (a page
  block, `--spine-real-pages` / `--spine-real-page-line`, dimmer in the dark) and the front cover, the side towards
  the camera on the turned shelf (`Book3D`'s `seen`); no back, no fore-edge, no filters, no shadow of its own.
  Each box stands in its flat spine's follow box (really set back, leaning only as far as the real boxes' room
  allows: the follow box's lean leaves out the flat row's stand-in shift for a set-back, two books leaning
  towards each other share the room, and a leaning box beside a moving book leans only as far as the room left
  now), and its flat spine is hidden. At rest only the selected book is out; while the row moves the books by the middle come out as in the
  flat row. Only books out of the row get their own layer (`will-change`). Covers load for the boxes only, so
  only those are decoded. On a slow device (the same meter) it steps down for the visit: the buffer to 1, then
  flat spines, then the flat row's own steps; a Preload number picked on the bar holds it.
- **Variation** (1.49.0, `spineVary.ts`, the developer bar's **Variation**): from each book's key, so the same on
  every load. Most books stand a little back (1–5% of their depth, about a third flush; on the flat row shown as
  a shift towards the near end, `backShift`), a few have a wider gap beside them (the book drawn thinner in its
  box), and most of those lean 1–3° into it, never further than the room there and never near the selection.
  Only inner elements move: the spines' boxes (the scroll snap targets) never change. None with reduced motion.
- **The shelf ends** (1.49.0): the wall, plank and lip end `--spine-shelf-end-margin` (1.5rem) past the first and
  last book (and past anywhere an end book can reach). The planes stay still and their wood moves with the row
  inside a clip (`--spine-clip-x`, `--spine-wood-x`, written only when they change, so nothing is written away
  from the ends). At the near end the plank's end face (`--spine-plank-end`) and the wall's edge
  (`--spine-wall-thickness`, `--spine-wall-edge`) show; the far end recedes into the far fade. The end padding
  beyond is page background.
- **Open item (1.49.0): the Mine handle on phones.** At the last book on a phone on its side (844×390, 667×320) the
  Mine handle covers the far corner of the plank's end; the front of the end stays visible. Parked, to judge on a
  real phone; the handle and the plank are unchanged.
- **No room** (`SPINE_ROOM_QUERY`, under 30rem wide, or under 18rem tall: a phone upright, 390×760, 360×740,
  320×640): the page shows Covers instead, with a note, and `data-spine-fallback="covers"` on `<main>`. Before
  1.42.0 it also needed 32rem of height, so phones on their side fell back too.

## Who uses the bands

- `LANDSCAPE_BAND`: the cover shelf's `--shelf-cover-height`, the Bookstack (`familyStack.css`, `FamilyStack.tsx`: rail + full-height pile, the sheet in
  the rail; docs/staircase.md, "Filters" and "The book sheet"), the hub, the journey screen's side column, `--content-max-books` (My Bookshelf,
  Library Books), and the scanner's viewfinder token.
- `PHONE_LANDSCAPE_BAND`: the spine shelf prototype's phone layout and its `--spine-*` tokens, the cover shelf's lower `--shelf-cover-height`, the Bookstack's compact rail, a child's home's smaller pieces, the
  journey screen's narrower side column, the journey screen and finale, the launch shelf, the
  cover crop sheet and the shared base styles.

## Two looks (1.66.0)

`ui/look.ts` puts `data-look="plain"` on `<html>` for the grown-ups' space, the developer tools and a
grown-up's own reading; anything else (the sign-in screen included) is `kids`. The plain tokens are at
the end of `theme.css`, light and dark, under the same names, so shared components, sheets and toasts
wear them. A new colour in the light block needs a dark one (`look.test.tsx`).

- Titles are in `--font-title` (Literata for grown-ups), stamped dates in `--font-stamp` (IBM Plex Mono).
  `src/fonts.css` bundles both and Nunito for children, Latin and Latin Extended only, precached.
- Icons are `ui/Icon.tsx`: one set of lines on a 24 x 24 grid (`ui/icons.ts`). Reader faces stay emoji.
- The grown-ups' space has four tabs (`GROWN_UP_TABS`), each with its pages (`GROWN_UP_PAGES`): a bar
  at the bottom of a phone, a rail down the left from 40rem wide. Only the bar marks itself for toasts
  to keep clear of (`.gu-nav__floor`); a toast must not treat the full-height rail as something below it.
- Menus and settings are `ui/Rows.tsx`.

## The grown-ups' Home (1.67.0)

`grownups/tabs/HomeTab.tsx`: reads to check, everything due back in the household, the family with
journey rings, new books, then a signed-in grown-up's own reading. `LoanSlip` is the date slip Home and
Loans share; Renewed and Returned there work on anyone's loan (`useAnyLoanActions`), while Library Books
keeps them to the reader's own. Reads to check are at `#/grownups/check` (`#/check` still opens them); a
read is confirmed by the signed-in grown-up, or by "pin" for someone who came in with only the PIN.

## Books and the one Scan button (1.68.0)

Books is one screen in three parts: Our shelf, Borrowed (`#/grownups/loans`) and Returned
(`#/grownups/returned`). A signed-in grown-up's `#/shelf` and `#/library` go there; children keep both.

Scan (`grownups/scan/ScanAnything.tsx`, in the bar and the rail) takes any barcode and offers what fits
(`whatIsIt.ts`): a loan that's out is returned or renewed, by its sticker or its own barcode; a shelf book
can be read; anything else is added to the shelf, made a set, or borrowed for someone. An unknown sticker
is kept for the book scanned next. One loan's Returned and Renewed are in the pinned footer, so they show
without scrolling on an upright phone. A grown-up's "I read this!" is `grownups/books/MyRead.tsx`.

## The grown-ups' Bookstack (1.69.0)

`#/grownups/stack` (`grownups/stack/GrownUpStack.tsx`, its own chunk): the signed-in grown-up's confirmed reads,
re-reads included, newest first, by the month they counted in (`myStack.ts`, pure and unit-tested). All time, this
year or this month. With only the PIN used there is no reader, and it opens Home.

- Upright phone (where `SPINE_ROOM_QUERY` doesn't match): the spines lie in a pile. The chosen one slides out and
  shows above, which stays put while the pile scrolls.
- Wider: the spine shelf's row (`SpineShelf`, panel look, no variation) standing on a line, with a month's stamp under
  its first book (`SpineBook.stamp`). The chosen book is beside the row in the landscape band and from 64rem, else above.
- Details: each time it was read, what it's about, and "Read again!". Back closes it (`useBackClose`).

## Family, Settings and the developer tools (1.70.0)

Pages under a tab are in `GROWN_UP_PAGES` (`grownups/helpers.ts`); each has a way back to its tab and its own title
(`GrownUpsArea.tsx`), and `settingsPages.test.tsx` checks that every one can be reached.

- **Family** lists the readers; each has a page (`#/grownups/family?reader=id`, `tabs/ReaderPage.tsx`): their reading,
  notes and "Needs a grown-up to check reads", their card, the barcodes on its back, Replace and Delete. Below the
  list: reads to check, notes, your own journeys, cards and posters.
- **Settings** is a list of rows in groups (`SettingsList` in `tabs/SettingsTab.tsx`), each opening its own page. "Motion
  and decoration" is what was Sky decoration (the same stored setting).
- **Developer tools** are one row in Settings, which says how many test switches are on (`dev/testSwitches.ts`). Their page
  has one button that turns them all off.

## Books, Settings and the spine cloths (1.75.0)

- **Books** (`.grownups__main--books`): the page is one grid and its wrappers are `display: contents`, so the title,
  the three choices (with their counts), the search and the rest are one row from 64rem (eight covers a row at
  1280 px), two from 40rem and three on a phone; under 18rem (large text) one under another. "New collection" is a
  link beside the title, or in the ⋯ menu from 64rem. A cover has no ⋯ of its own: tapping it opens the book's sheet,
  with the same actions. The list keeps its buttons.
- **Settings**: the mock-up's groups. Two rows can lead to one page (Name and Time zone, Save and Restore, Sync and
  Add a device). "Leave or reset" also links to Sync, where leaving or deleting the synced household is.
- **The grown-ups' spines** wear one of sixteen cloths, each with its own lettering (`--spine-cloths`, plain look
  only): the nearest to the cover's colour, or one picked by the ISBN when the cover's colour isn't known
  (`spinePaint.ts`). Every pair is 4.5:1 or better (`spinePaint.test.ts`). The children's shelf has no cloths and
  keeps the Bookstack's colours.
