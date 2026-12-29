# The opening screen and its launch shelf (since 1.22.0)

## The screen (paper since 1.79.0)

`#/` wears the children's paper look for everyone; a grown-up's plain look starts after their PIN (`lookFor`,
`src/ui/look.ts`). `Splash.tsx`, styles in `src/ui/base.css` (`.splash--home`), pieces from `src/ui/standins`.

- **Sky**: `.page--sky`, as My Bookshelf; `#/scan` has it too, with its own layout unchanged. Its sun and clouds are
  copies of the journeys', precached with the stand-ins, so they show offline.
- **Pieces**: the scan button is one large blue tag (`paper-tag--scan`), "Who's reading?" a small tag, each reader a
  card (`paper-tag--tile`) with their emoji face. A child's card has the `card` PaperIcon; a grown-up's reads to check
  use the `check` icon. Each piece has its plain colour under its picture, so words are on paper from the first frame.
- **Laid out from the top, never centred up and down**: the readers load after the first frame and must not move the
  bookcase (its zoom is measured once) or the button. From 46rem tall the parts spread out by `vh` and the Grown-ups
  link stands at the foot; the pieces don't stretch.
- **Tiles**: two to a row on a phone, three with more than four readers (`MANY_READERS`). A phone on its side has
  lower tiles, the name beside the face, so four readers and the link fit without scrolling. Tall and wide
  (40 x 50rem) has bigger pieces.

## The shelf

The screen's header is a bookcase. On a cold start of the app it assembles and fills with books,
large in the middle of the screen, then zooms out into its place while the rest of the splash fades
in (since 1.28.0); after that (and whenever it doesn't play) it is simply the finished shelf. It is
decorative and never holds anything up: the intro ends at 1.8 s, any tap or key ends it at once, and
the Scan button, the reader tiles and the Grown-ups link (with its gate) are in their places from the
first frame. The one tap that ends the intro is swallowed (it doesn't press what is under the large
shelf); every tap after that works as usual. The plan and the measurements behind it are in
[launch-screen-plan.md](launch-screen-plan.md).

- **Where**: `src/launch/launchRule.ts` (pure, unit-tested: whether it plays, the state machine,
  the timing, the zoom's start `launchZoom`), `src/launch/launchPalette.ts` (the book colours, pure),
  `src/launch/launchPage.ts` (the once-per-page decision from the browser), `src/launch/useLaunch.ts`
  (the intro's state, held by `ReaderPicker` in `src/screens/Splash.tsx`, so the shelf and the rest of
  the splash follow it), `src/launch/launchSkip.ts` (swallowing the skipping tap's click),
  `src/screens/LaunchShelf.tsx` and `launchShelf.css`. In the main bundle (it renders in the splash's
  first commit; a lazy chunk would pop in after it).
- **When it plays** (`launchMode`): only if the page started at the splash (`#/` or no hash; any
  deep link, `#/card/<token>`, `#/scan` and so on, never plays it), was reached by a fresh navigation
  (not a reload: update reloads, "Check for updates" and the database-upgrade reload are reloads; not
  back/forward), and it hasn't played in this tab yet (sessionStorage `library-card:launch-seen`, set
  right after the shelf's first commit when it plays; sessionStorage ends with the tab, so "Reset
  this device" needn't clear it). A resumed app or a page restored from the back/forward cache
  doesn't reload, so nothing replays. Later visits to the splash in the same page show the finished
  shelf (`launchPage.ts`).
- **Motion**: Motion and decoration Full builds it all, large, and zooms it out into its place while the
  splash's content fades in; Reduced keeps the case built and fades the books in, in place, with the
  content shown (no zoom); None, or the system's reduced motion, shows the finished splash at once.
  Turning reduced motion or None on while it plays finishes it; turning Full down to Reduced stops
  the zoom (the shelf in its place, the content shown). There is no frame sampling at launch: the slow-device budget needs a
  second of frames, and the app's own start-up work would make every device look slow; the
  animations run on the compositor, so that work doesn't stall them.
- **The state machine** (`launchStep`): idle → playing → done. A skip (any `pointerdown` or
  `keydown`, from passive capture-phase listeners) or the end finishes it. Since 1.28.0 the end is
  when the shelf's animations have all finished (`getAnimations({ subtree: true })`, their `finished`
  promises), not a timer from the first render: on a slow cold start the browser starts the
  animations with the first frame it commits, which on the Chrome 103 tablet emulator came about
  450 ms after React's effects, and a timer from there cut the zoom and the fade short (they snapped).
  A timer of `LAUNCH_SAFETY_MS` (3 s) from the first animation frame is only a safety net. The skipping tap's click is swallowed (`swallowNextClick`: a capture-phase click
  listener on the window stops it before anything hears it, once; the next tap, a tap that turns into
  a scroll, or 1.5 s without a click ends that). Keys skip but aren't swallowed. Before 1.28.0 the tap
  went on to its button.
- **The zoom** (since 1.28.0, Full only): `LaunchShelf` measures its case's finished box and the view
  (`document.documentElement`'s client size) in a layout effect, before the first paint, and
  `launchZoom` gives the start: centred in the view, as large as fits 90% of its width and 60% of its
  height, at most `LAUNCH_ZOOM_CAP` (3) times its size. Below `LAUNCH_ZOOM_MIN` (1.15) there's no zoom
  (the shelf builds in place, the content shown), nor when its place isn't wholly in view. The start
  is inside the view and so is every step to its place, so no scroll bar and no Android page
  zoom-out. One Web Animation on the case, `transform: translate(…) scale(…)` to `none`, with
  `fill: backwards`: the case's resting style is the finished shelf, a skip cancels the animation,
  and it has no `will-change` of its own (the animation promotes it only while it runs; Chrome
  rasterises a running transform at its largest scale, so the large shelf is sharp there). A phone in
  portrait grows it only about 1.2–1.5× (the shelf is already most of its width): it mostly glides up
  from the middle; a phone on its side, a tablet and a desktop reach 3×.
- **The content** (since 1.28.0): everything under the splash's header is one box,
  `.splash__content` (laid out as the page lays out its children: `gap: inherit`). While the shelf
  zooms the splash has `splash--launch-zoom`, and the box fades in from opacity 0
  (`--launch-content-start`, `--duration-launch-content`, `fill-mode: backwards`): opacity only, so
  nothing moves, and finishing early just removes the class.
- **Timing** (`LAUNCH_TIMING`, mirrored by tokens in `src/theme.css`, a test keeps them equal):
  Full (since 1.28.0): the back fades and the sides rise over 250 ms; the three boards slide in from
  100 ms, 40 ms apart, 180 ms each (done at 360 ms); the 18 books drop from 250 ms, 40 ms apart,
  380 ms each with a small bounce (the last lands at 1,310 ms); the shelf zooms out from 1,150 to
  1,800 ms (`--launch-zoom-start`, `--duration-launch-zoom`, ease-in-out); the content fades in from
  1,350 to 1,800 ms. Reduced: the books fade in, 20 ms apart, 260 ms each (600 ms). Never more than
  2 s (`LAUNCH_CAP_MS`, tested).
- **Paper (1.79.0)**: every part is a plain colour with its edges and shadow in CSS (`--launch-cut`, `--launch-lift`:
  static, never animated), and over it a small see-through grain picture (`--standin-paper` on the sides and books,
  `--standin-wood` on the boards and back). One grain suits every colour, light and dark. Nothing waits for them: until
  they load the shelf is the same without grain. No filters or blend modes.
- **Art**: plain HTML boxes, no SVG: a back, two sides, three boards and two rows of nine books of
  varied widths and heights (every third with a pale band). Only `transform` and `opacity` animate,
  each part one animation with `fill-mode: backwards`, so the natural layout is the finished shelf and
  finishing early just removes the class. `will-change` only while it plays. 25 animated parts with
  the case's zoom (at most 25), about 30 elements. `aria-hidden`, `pointer-events: none`, no text.
- **Sizes**: `--launch-shelf-width` 15 rem by `--launch-shelf-height` 6 rem; on a phone on its side
  (the splash header is one row, `max-height: 30rem`) 9 by 3.5 rem; tall and wide (40 x 50rem) 20 by 8 rem. No viewport units.
- **Colours**: tokens only, light and dark: `--launch-wood`, `--launch-wood-shade`,
  `--launch-back`, `--launch-shadow`, `--launch-cut`, `--launch-book-band` and `--launch-book-1` … `-8` (each book
  colour 4:1 or more against the back in both themes; a test keeps it at 3:1 or more). The books take
  the palette in steps of three, so neighbours differ and all eight appear.

## Real colours (later)

`launchBookColours(given)` takes an optional list of `#rrggbb` colours and uses them first, the
palette for the rest, so the shelf can show the household's own covers without other changes:

1. Read `library-card:cover-colours` (localStorage, written by the Bookstack:
   `parseColours` in `src/staircase/coverColour.ts`; at most 2,000 entries, newest last, parsed in
   well under a millisecond on a desktop). Skip the empty entries.
2. Take the newest 18 and run each through `spineColours()` (same file) so they look like spines.
3. Pass them as `<LaunchShelf colours={…} />`. First run or an empty library: no colours, the palette.

These are data, not tokens (the same exception as the stack's covers); keep the art test's "no
colour in the markup" check for the palette case.
