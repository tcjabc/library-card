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
| `--content-max-wide` | 64rem | Wide pages (My Bookshelf, Library Books) and the Bookstack in portrait; the Bookstack drops it in `LANDSCAPE_BAND`. |
| `--stack-rail-width` | 20rem | The Bookstack's rail in `LANDSCAPE_BAND` on a tablet: the header, the count, the filters (All time \| Year \| Month on one row), the stack switcher and the book sheet. |
| `--stack-rail-width-compact` | 16.5rem | The same rail in `PHONE_LANDSCAPE_BAND`: still Back, the mode button and the sound button on one row, the filters one under another. |
| `--stack-switch-width` | 16rem | The Bookstack's stack switcher's least width over the pile (portrait), so its arrows stay put. |
| `--segmented-height` / `--segmented-height-compact` | 3rem / 2.75rem | Segmented rows; compact in the phone rail. |
| `--scanner-max-height` | 70vh, 55svh in `LANDSCAPE_BAND`, 50svh in `PHONE_LANDSCAPE_BAND` | Camera viewfinders. |
| `--tap-target` / `--tap-target-lg` | 3.5rem / 4.5rem | Kid tap targets (56 px at least). |

A layout value a screen needs and doesn't find here goes into `src/theme.css` first, then gets used from there.

## Who uses the bands

- `LANDSCAPE_BAND`: the Bookstack (`familyStack.css`, `FamilyStack.tsx`: rail + full-height pile, the sheet in
  the rail; docs/staircase.md, "Filters" and "The book sheet"), and the scanner's viewfinder token.
- `PHONE_LANDSCAPE_BAND`: the Bookstack's compact rail, the journey screen and finale, the launch shelf, the
  cover crop sheet and the shared base styles.
