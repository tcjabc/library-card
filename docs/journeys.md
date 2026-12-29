# Reading Journeys

A reader picks a journey in the gallery (`#/journeys`); every confirmed read after starting climbs one step,
re-reads included (since 1.50.0; before, only a book's first read counted), the same reads the Bookstack counts. A
read counts from when the child read it (`read_at`, at or after the journey's `started_at`), not when a grown-up
confirmed it: a pending read never counts, and once confirmed it fills its step from its read time. Progress is
worked out on each device from the reader's read events (`listReadEventsSince`, one indexed range), never stored or
synced; read summaries are not used for it. A re-read puts the same cover on another step. Updating to 1.50.0
counts the confirmed re-reads already made since a journey started, so a journey can jump forward (and complete,
celebrating once on each device as any completion does). The journey screen (`#/journey`) shows the steps as a vertical track: the
finish at the top for rising journeys, at the bottom for Ocean Deep (it goes down). Config: `src/journeys/journeys.ts`
(steps, direction, stage labels in `src/strings/en.ts`, a theme colour `--journey-*` each). Progress:
`src/journeys/progress.ts`. Completion: `src/journeys/completion.ts`.

**Resolving a journey (since 1.25.0).** A reader's `journey_id` is a built-in id or a household's
custom journey (`custom:<id>`, the `custom_journeys` table: a theme, a length of 3–30 and an
optional name). Everything that shows or checks a reader's journey resolves it through
`src/journeys/resolve.ts` (`resolveJourney(id, customs)`, `loadJourney(store, id)`):
- status, completion, the celebration, Grown-ups → Family, the journey screen and its scene, and
  the poster;
- a built-in resolves to its own definition, unchanged, without reading storage;
- a custom one takes its theme's scene, art, colours and direction, its own length and name
  (default "<Theme> · N books"), and the theme's stages scaled to its length.

The scene, scene art, backdrop colour and poster art are looked up by `theme`, never `id`. A custom
journey's scene travel is `customTravel(N)` (about 34 px a book, 100–640 px) with the theme's
layer factors; built-ins keep their own.

**Built-in journeys are 15 books by default (since 1.52.0).** The step counts in `journeys.ts` never
change: readers on a built-in, and their history, depend on them. A new start picks a length instead
(15, or 5–30; `STANDARD_LENGTH`, `MIN_NEW_JOURNEY_STEPS`, `STANDARD_PRESETS` in `src/journeys/resolve.ts`):
- **At the built-in's own length** (Rapunzel's Tower at 15, Rocket at 30) it starts under the
  built-in's id, as before.
- **At any other length** the reader's `journey_id` is `custom:std-<theme>-<steps>`, for example
  `custom:std-rocket_through_space-15`. `startStandardJourney` saves that row in `custom_journeys` with
  the start, in one transaction: fixed id, fixed times, no name, archived from the start (docs/sync.md).
- **On screen it is the built-in**: its title, emoji, colour, scene and finale, with stages and scene
  travel scaled to the length. `resolve.ts` reads theme and length from the id alone, so it is right
  even before the row has synced. It is never listed under "Our journeys", in Grown-ups → Family →
  Journeys, or in the sync counts.
- **In the gallery** a built-in's card shows 15 books, or the reader's own length while they're on it;
  its ✓ count adds every length together.

**The shortest length offered is 5 (since 1.55.0)**, wherever one is chosen: starting a journey, the household's own,
posters. The data's rule stays 3 (`MIN_CUSTOM_JOURNEY_STEPS`), so journeys of 3 and 4 books that already exist still
load, sync, restore, finish and print. "Play finale" in the developer tools still takes 3 and 4.

**Starting one** (`StartJourneySheet.tsx`): a child picks it, then "A grown-up is here" opens the check
used for reads (`GrownUpCheck`: the household PIN, set first if there is none; it always
asks, and doesn't open grown-up mode). The grown-up then sees the length, can change it, and starts it.
"Later", ✕ and Back save nothing, so there is no waiting state. A grown-up reader goes straight to the
length. The length can't be changed after the start.

The household's own journeys ("Our journeys") need the same check for a child, but have no length to
pick: passing it starts the journey at the length it was made with. A grown-up reader starts one with a
tap, confirming first only if another journey is going. Who needs what is `startSteps`
(`src/journeys/startFlow.ts`).

**Custom journeys on screen (since 1.26.0).**
- **Making them:** grown-ups make them in Grown-ups → Family → Journeys (or "Create custom journey"
  under Cards → Journey posters):
  - a picture (one of the eight themes, fixed once made);
  - a length of 5–30 books, only ever made longer (one of 3 or 4 made before 1.55.0 keeps its length);
  - an optional name.
  Archiving hides one; nothing is deleted.
- **The gallery:** an "Our journeys" group above the built-ins shows the ones that aren't archived.
  The journey a reader is on stays in their gallery even once it's archived.
  - A custom card shows its name (or its theme's) above "N books", and long names stop at three
    lines.
  - "Active" and the completed counts match the reader's `journey_id`, as for built-ins.
- **Everything else** works as for a built-in: starting and switching, the hub tile, the journey
  screen and scene, completion at its own length, the celebration ("You finished <name>! N new
  books!"), and the seen settle, which is kept per journey record.

## The screen (since 1.38.0)

`JourneyScreen.tsx`, `journeys.css`; the band and tokens in docs/layout.md.

- **Back** is the round button in the top-left corner (`BackFab`, `.back-fab`, 56 px, safe-area aware), in
  every orientation: it stays put however far the track scrolls. Before 1.38.0 Back was a row at the top
  of the page, and centring the reader's step on arrival left it 700–1,000 px above the screen. It is
  rendered beside `<main>`, not inside it (the scene's rule for main's children would make it scroll), and
  dialogs (the finale, the celebration, a grown-up's note) open above it.
- **Portrait:** Change journey is a row of its own on the right, level with Back; the title block and the
  track follow (the first step at y = 347, was 363). Up to 50rem wide the track keeps clear of Back on both
  sides; up to 30rem on the left only, the path following the dots a little right of the middle, so a stage
  label ("Observation") fits in its column at `--text-sm` and never passes under Back.
- **Landscape band** (a tablet or phone on its side): a side column on the left, `--stack-rail-width` wide
  (`--stack-rail-width-compact` on a phone), sticky under Back: the title (`--text-xl`), N more books to go
  (`--text-lg`, one line) and Change journey. The track fills the rest of the width and the whole height
  (the first step at y = 111, was 363). The page still scrolls as one, so the scene, its parallax, the
  one-time settle and centring the reader's step on arrival work as before.
- **Redwood Tree** (1.54.0) has its own track, the paper tree: see "Paper art".

```
(←)                         |      ⑫  Through the clouds
+------------------------+  |      ⑪
| 🎈 Hot-Air Balloon     |  |     (🦊)  📖
| 11 more books to go!   |  |      ⑧  Over the fields
+------------------------+  |      ⑦  …
     Change journey         |
  side column (sticky)      |  the track, full height
```

## Completion

`checkJourneyCompletion` finishes the active journey once every step is filled. It runs after every read, and while
the hub, the gallery or the journey screen is open (`useCompletionCheck` → `watchJourneyCompletion`): when the
screen opens and again after every change to reads or journeys, from this tab, another tab or another device (a
grown-up confirming a read elsewhere, a sync). So the journey screen never sits at "0 more books to go!": the
completion sends the reader to the gallery with the celebration (its finale first, see "Finale"). Checks never
overlap.

The celebration of a custom journey waits until the custom journeys have been read
(`resolveWhenLoaded` in `src/journeys/resolve.ts`, `useCustomJourneyList`), so its first paint already
has the journey's emoji, colour and name; before 1.27.0 it flashed 🏆 and the brand colour first. A
custom journey this device doesn't have yet (not synced) still celebrates, with the plain 🏆.

## The finish (since 1.55.0)

When a finished journey plays, and what plays for a journey in cut paper (Redwood's moves; each journey's payoff is in "Paper art"). The other journeys are asked
about in the same way, then play their "Finale", below.

- **When** (`src/journeys/finishRecord.ts`, pure rules, unit-tested; `CelebrationHost.tsx`):
  - Finished while `#/journey` is open: it starts at once, over that screen's redirect to the gallery.
  - Anywhere else: a pop-up, "See the finish" or "Later" (`FinishQuestion.tsx`). The pictures load behind it.
  - "Later" (also ✕, Escape, Back, a tap outside): the hub's journey tile says "See your finish!" and opens it. The pop-up asks
    again at the next sign-in, not after a reload. A new journey can start, and trophies and parent notes don't wait for it.
  - Several waiting: oldest first. "Later" puts them all off; one finished after that asks again.
  - Nothing shows on the sign-in screen, in the grown-up area or while sync is paused.
- **What this device keeps**: `library-card:finish-played` (its medal has shown) and `library-card:finish-later` (put off), by
  reader journey, apart from `library-card:celebrated`, which only the medal's button writes. The button clears both. Never
  synced or backed up.
- **What plays** (`src/journeys/finale.ts`: `finishStep`, `finishTimes`; `paperMoves.ts` the moves; `FinishCelebration.tsx` the
  phases and their time; `paper/PaperFinale.tsx` the picture):

  | Phase | Time | |
  |---|---|---|
  | `pan` | 0.6 s still, then 3 s (5 books) to 6 s (30) | up the whole tree, the squirrel hopping up from the ground |
  | `payoff` | 2 s | it leaps to the top of the crown; butterflies burst out round it |
  | `zoom` | 1.5 s | out to the whole tree; the squirrel keeps a smallest size. The close-up layers are gone by half way: painting both sets cost most |
  | `stars` | 2.5 s | dusk, and "Well Done" in stars |
  | `party` | | the medal card, as every celebration's |

- **Skipping**: the first time on a device, a tap, Enter and Space do nothing. Once played, they go to the medal. Back and Escape
  always leave: not seen, the same as "Later". So does the dialog closing with no cancel event (newer Android Chrome).
- **Hiding the app** pauses the moves and the time (`phaseClock.ts`); it carries on when it's back. Turning the screen carries on
  from the same moment.
- **Still**: with reduced motion or Motion and decoration None, two still pictures, the finish and the zoomed-out "Well Done", each with
  Next, then the medal (no confetti with reduced motion). Slow frames lower the level as on the journey screen, for the rest of
  the finish; the lowest goes to those stills, never straight to the medal.
- **Pictures**: it waits up to `FINISH_ART_WAIT_MS` (5 s), then shows the plain celebration; also without the trunk, the crown, the
  zoomed-out forest or the words. `finishPictures` leaves out what it never shows (pale branches, unread steps). The words, stars and
  twinkle (`scripts/bake-journeys/stars.mjs`, `paper/shared`) are for every paper journey.
- **The status bar** takes the colour at the top of the picture while it plays (the sky, dimmed in dark mode, then dusk) and goes back
  after (`useBarColour.ts`, `barColour.ts`). iOS 26 ignores `theme-color` and takes the background of the fixed box at the top of the
  screen (the dialog, or a `#/dev/<name>` page), so both that and `theme-color` are set.
- **Dark mode**: the dimming sheet is under the stars and the squirrel, which stay bright.
- **Developer tools → "Play finale"** plays it too, as the first time or again.

## Finale (since 1.27.0: the journeys not in cut paper)

A drawn journey's celebration starts with a short finale: the journey's scene, filling the
screen, glides the last stretch to its finish end; then the celebration (the title and "N books")
shows on a journey-colour card over the scene, with the confetti; then "Next" goes to the gallery, as
before. It is keyed by the journey's `theme` through the resolver, so custom journeys of any length
(3–30, either direction) get it for free. When it plays, "Later" and the hub's tile are in "The finish".

- **Where**: `src/journeys/finale.ts` (pure, unit-tested: the plan, the phases, the guard; in the
  startup bundle, since a celebration can show on any screen), `src/journeys/finaleGlide.ts` (the
  glide's offsets), `src/screens/journeys/CelebrationHost.tsx` (`JourneyCelebration`: the phases, the
  timers, skip, focus, confetti), `src/screens/journeys/JourneyFinale.tsx` (the scene in the dialog:
  its own lazy chunk) with `journeyFinale.css`, and `sceneArt.ts` (the scenes' lazy art, shared with
  the journey screen, so both load the same chunk).
- **Which journey**: the completed record's `journey_id` (`dueCelebrations`), never the reader's
  active journey, so a journey finished on another device while the reader started a new one still
  shows its own scene.
- **Phases**: `waiting` (the scene's art loading, or the tab hidden) → `playing` → `party` (the card).
  It starts only once the art has rendered and the tab is visible. With no art within
  `FINALE_ART_WAIT_MS` (800 ms) of the tab being visible, a chunk that can't load, or no resolved
  journey (a custom one not synced yet: the plain 🏆), it goes straight to the party without the scene:
  the celebration as before 1.27.0. A tab hidden while the finale plays goes to the party; the confetti
  waits until the tab is visible again.
- **The glide**: the journey screen's settle (`settleOffsets`) from `FINALE_APPROACH_STEPS` (3) before
  the finish (or the start of a shorter journey) to the finish end (`stepShift` of the last step), over
  `--duration-finale-glide` (1.2 s, `FINALE_GLIDE_MS`, the settle's time): a transform on each layer's
  inner box, on layers that already have their own compositor layer. About 60–100 px on the near layer
  at any length. The scene fades in over `--duration-finale-in`; the card comes in over
  `--duration-finale-card`. The party starts at `FINALE_PARTY_AT_MS` (2.4 s).
- **The scene fills the dialog** (`height: 100%`), not the large viewport the journey screen uses
  (`100lvh`): the celebration never scrolls, so an iPhone's toolbar never covers the finish-end art at
  the bottom (Ocean Deep's sea floor).
- **Motion levels**:
  - Full: the glide, with the scene's ambient loops (they stop when the party starts);
  - Reduced: the glide, no loops;
  - None (Motion and decoration): the still finished picture for `FINALE_STILL_MS` (1.5 s), then the party;
  - the system's reduced motion: the still finished picture with the card at once and no confetti.
  - Slow devices: frames are measured while the finale plays, with the journey screen's rule
    (`sceneFrame`; Developer tools → "Pretend slow frames on journey screens" counts here too). A
    verdict down to Reduced only drops the loops; one down to None ends the finale at once, the scene
    in its finished state (never frozen half-way).
- **Skipping**: a tap anywhere, Enter, Space, Escape or Back during the finale shows the card at once.
  None of them finishes the celebration. Back on Chrome 103 changes the page behind (the dialog stays;
  going all the way back to the card screen hides it until the reader is active again); newer Android
  Chrome can close the dialog itself, which the dialog undoes and treats as Escape. The app's own
  redirects (the journey screen sending the reader to the gallery as the journey completes) don't skip:
  `navigate()` tells the router which hash changes are the app's (`navigationTracker` in
  `src/router.ts`).
- **Once only**: as before, only "Next" (or Escape on the card) marks the journey celebrated on this
  device (`markCelebrated`, the device-local list), and neither works in the first
  `FINALE_NEXT_GUARD_MS` (500 ms) after the card appears, so the tap that skipped the finale can't
  also finish it. A reload, a hidden tab or the grown-up area mid-finale marks nothing: it plays again
  from the start next time. Every device plays it once (sync is unchanged). Several finished journeys
  waiting each get their finale, oldest first.
- **Accessibility**: the title is in the dialog from the start (visually hidden during the finale);
  the dialog has the focus during the finale and "Next" once the card is up. The scene is decorative.
- **Flourishes (since 1.29.0)**: each theme's finish end does one thing while the scene glides in,
  drawn only for the finale (each scene's default export takes `finale`, `SceneArtProps` in
  `scenes/art.ts`; without it the art is the journey screen's, byte for byte, and a test pins its
  1.28.0 markup). Redwood Tree has its paper finish instead ("The finish"). In the scene's own lazy chunk, 4–10 extra elements each (at most 15, tested):
  | Journey | Flourish | Pieces (kinds) |
  |---|---|---|
  | Hot-Air Balloon | the finish balloon lifts 2 rem; a banner on two ropes unfurls beneath the basket | the balloon in a lifting box (`lift`), the banner (`unfurl`) |
  | Ocean Deep (down) | the chest's lid swings open on its left hinge; a gold glow; three coins rise out | the chest drawn as body and lid (`open`), glow (`glow`), coins (`coin`) |
  | Ocean Cliff | the lamp glows and its beam sweeps once across the sky, about the lamp | glow (`glow`), beam (`sweep`) |
  | Skyscraper | three fireworks burst above the rooftop and antenna | bursts (`burst`, `Burst` in `parts.tsx`) |
  | Rapunzel's Tower | a bigger flag rises up a taller pole on the roof; three sparkles by the braid window | pole, flag (`raise`; it takes the swaying flag's place), sparkles (`pop`) |
  | Ladder to the Moon | a soft halo grows round the moon; three sparkles | halo (`glow`), sparkles (`pop`) |
  | Rocket Through Space | lift-off: the rocket rises 3 rem; the exhaust trail stretches down; two puffs | the rocket in a lifting box (`lift`, `--lift`), trail (`trail`), puffs (`pop`) |
  - **Rules**: `Flourish` (one piece: a whole `<svg>` with `scene-finale scene-finale--<kind>`) and
    `Lifted` (an existing piece the finale lifts: without `finale` it is drawn exactly as before) in
    `parts.tsx`. Each kind has one rule in `journeyFinale.css`, only under `.journey-finale--shown`:
    one animation, transform and opacity only, from a `from`-only keyframe to the element's resting
    style, which is the finished state (the lid open, the beam at its last angle, the balloon up).
    At the party (skipped, ended, slow frames down to None, the tab hidden) and when the finale is
    still (Motion and decoration None, reduced motion: `.journey-finale--still`) they have `animation: none`
    and show finished; with reduced motion too. A flourish never loops; the scene's own loops (Full)
    stop at the party as before. Colours from `--journey-scene-*` tokens with light and dark values
    (new: `balloon-banner`, `balloon-banner-shade`, `ocean-glow`, `cliff-beam`,
    `tower-firework-a`–`c`, `rapunzel-sparkle`, `ladder-halo`, `rocket-trail`); distances from
    `--space-*`.
  - **Timing**: the flourish starts at `--finale-flourish-start` (0.9 s, `FINALE_FLOURISH_START_MS`:
    `JourneyFinale` adds `journey-finale--flourish`); each piece starts its order (`--i`) ×
    `--finale-flourish-stagger` (150 ms) after that and runs its kind's `--duration-finale-<kind>`;
    all are done by 2.2 s (tested), before the card at 2.4 s. The glide runs 0–1.2 s as before.
    Before 0.9 s the lifted pieces and the chest's lid are drawn as the art was (not lifted, shut)
    and the other pieces aren't drawn at all (nothing waits out a delay as a hidden layer).
  - **Cost**: the visible pieces are what costs (on the Chrome 103 phone emulator, which draws in
    software, the finale ran about 5–7 ms a frame slower than 1.28.0's glide-only one, and the same as
    1.28.0 with the pieces hidden); large translucent shapes cost the most there, so the lighthouse
    beam is 12 rem long. Slow devices step down as before (Reduced keeps the flourish; None ends the
    finale with it finished).
  - **Motion levels**: Full: glide, flourish and loops; Reduced: glide and flourish; None or reduced
    motion: the still finished picture, flourish included. A slow-frame step down to Reduced keeps
    the flourish; down to None ends the finale with it finished.
  - The card is an opaque journey-colour card above the scene, so its text and "Next" read the same
    over any flourish, light or dark.
- **Developer tools → Journey finale → "Play finale"**: plays a pretend finished journey (a journey,
  and a length: its own plays the built-in, any other a pretend custom journey) over the developer
  tools, through `finalePreview.ts` and `CelebrationHost`. Nothing is read or written, and "Next" only
  closes it.

## Scenes (since 1.18.0)

No journey uses these now: all eight are drawn in cut paper instead (`PAPER_THEMES`, "Paper art" below), their flat
scenes are gone and `SCENES` is empty. The code that moved them is still here, and this section and the drawn finale's
describe it. A unit test checks that every journey has one or the other. The plain track with the journey's emoji and colour is what a paper journey falls back to when its art can't be
had, and what a new journey starts with.
The gallery, the hub tile and the celebration are unchanged.

**Oldest browsers:** Chrome / Edge 103 and Safari 15.4 (CLAUDE.md, "Build"). Safari 15.0–15.3 can't run
the app at all: the celebration, like every sheet, is a `<dialog>` opened with `showModal()`, new in 15.4.

Travel grows with the steps, about 30–40 px a step (a unit test keeps it there, and within `MAX_TRAVEL`), so a
short journey still shows its finish-end art (the canopy, the lighthouse, the antenna) near the finish. Journeys
longer than `MAX_TRAVEL` / 28 steps take the whole 640 px
(about 26 and 21 px a step): the cap wins, and the test expects exactly `MAX_TRAVEL` for them.

- **Where**: `src/journeys/scene.ts` (pure, unit-tested: which journeys have a scene, the layers, the shift, the
  settle, the motion rules, each layer's transform), `src/journeys/journeySeen.ts` (the seen step),
  `src/screens/journeys/JourneyScene.tsx` (the layers and their motion), `src/screens/journeys/sceneScroll.ts`
  (moving the layers with the scroll; the browser is passed in, so it's unit-tested), `src/screens/journeys/scenes/*.tsx` (each scene's art, one lazy chunk each, about
  1.1–1.7 KB gzipped; `parts.tsx` holds the shared cloud, which takes a token pair, and the star sparkle), `src/screens/journeys/journeyScene.css`. The journey screen itself is a lazy chunk too.
- **Layers**: far (slowest), mid and near (fastest), each an inline SVG group in a fixed backdrop behind the page
  (`position: fixed`, the large viewport's height, so no gap when a phone's browser bar slides away; `100vh` first
  for browsers without `lvh`, kept in the production CSS by its target, see CLAUDE.md "Build"). The track's
  rows (stage label, numbered dot, cover, the reader's avatar) are real DOM rows over it and never move with it.
  Each layer is taller than the view by its travel (`layerTravel`: its factor × the scene's travel, both clamped:
  `MAX_FACTOR` 1.5, `MAX_TRAVEL` 640 px) and sits the shift × its travel up. Near art (hills, sea floor)
  extends past the screen's edges so a shift never shows a gap. Each layer has `will-change: transform` in every
  decor level: its own compositor layer, so moving it never re-rasters its art (without it, Reduced and None
  re-rastered about 2,500 tiles per scroll of the 30-step Rocket, since with no loops nothing else promoted the
  layers).
- **The shift** (0–1): how far down the page the reader has scrolled (`scrollShift`: 0 at the
  top end of the track, 1 at the bottom end). Rising journeys start at the bottom, so as the reader climbs the
  world moves down; Ocean Deep starts at the top, so as they dive it moves up. A page that can barely scroll
  (Ocean Deep's five steps on a tall screen) uses the reader's step instead (`stepShift`): under a quarter of a
  view of scroll range it's the step's place, from three quarters it's the scroll, a smooth mix in between
  (`SCROLL_BLEND`), so a phone's browser bar sliding away never makes the scene jump.
- **Applying the shift** (since 1.20.1, `sceneScroll.ts`): each layer's own inline transform
  (`layerTransform`: a translate3d, rounded to 0.1 px, written only when it changes). Nothing is set on the
  scene's root: before 1.20.1 the shift was a custom property (`--journey-shift`) on the root, which every element
  of the scene inherits, so each scroll frame restyled the whole scene (87 of the Rocket's 91 elements, 125 of the
  Ladder's 135) instead of the three layers. One passive scroll listener reads `scrollTop` in the scroll event;
  the page's scroll range and the view's height are kept from the last resize (the window's `resize`, and a
  ResizeObserver on the track for content changes), so the animation-frame callback only writes. Reading the
  scroll inside that callback forced a style recalculation every frame (the ambient loops had just changed
  style). At most one frame per change; no other script runs while scrolling.
- **The settle**: when the reader's step has changed since they last saw the screen, each layer starts where the
  old step put it (`settleOffsets`; the near layer at least `MIN_SETTLE_PX`, 60 px, and at most its travel, far
  and mid scaled by their factors, so even one step of a long journey shows) and glides to where the new one does
  over `SETTLE_MS` (1.2 s), a transform on
  the layer's inner box with `will-change` only while it runs. First visit: no settle. It never replays: the seen
  step is recorded on every visit, whatever the motion setting. While the screen is open, a step change (a read
  arriving) settles too.
- **The seen step** (`journeySeen.ts`; a paper journey uses it differently, "Saved hops"): localStorage `library-card:journey-seen:<readerId>:<journeyRecordId>`, the
  step the reader last saw for that journey (a new journey starts fresh). Device-local: not synced, not in backups,
  cleared by "Reset this device" with the app's other `library-card:` keys. Decided while rendering by reading only,
  written in an effect (the Bookstack's `stackSeen.ts` pattern).
- **Motion** (`sceneMotion`), from Grown-ups → Settings → Motion and decoration (`library-card:stack-decor`, shared with
  the Bookstack's clouds): Full = gentle ambient loops (bob, drift, rise, sway, glimmer, fall, blink, flicker: CSS animations only,
  at most `MAX_LOOPS` 15 per scene) and parallax; Reduced = parallax and the settle, no loops; None = a still
  picture at the reader's step. The system's reduced motion is always still: no loops, no parallax, no settle (and
  the avatar stops bouncing, as before).
- **Slow devices** (since 1.21.0, `src/journeys/sceneBudget.ts`, `src/screens/journeys/sceneFrames.ts`): the
  Bookstack's per-visit drop-out rule, shared from `drawBudget.ts` (`budgetDue`, `nextBudget`,
  `SLOW_FRAME_MS`; see docs/staircase.md, "Decor level and the drop-out rule"). After about a second of measured
  frames (at least 1 s over at least 30 frames, so a device under 30 frames a second still gets a verdict),
  frames averaging over 22 ms lower the scene a level for the rest of the visit: Full → Reduced (the ambient
  loops stop: the `journey-scene--loops` class goes, nothing re-mounts) → None (the parallax stops and each layer
  is frozen exactly where it is: no move, and nothing moves it again this visit, not a resize or a step change;
  `layerDriver` in `sceneScroll.ts`). A scene that opens still (Motion and decoration None, reduced motion) has no
  earlier position, so its layers go to the reader's step's place (`placeLayers`), as before. Never back up within the visit, and
  the Motion and decoration setting is never changed: the next visit starts from it again. The level drawn is the least
  of the setting, this visit's cap and, with reduced motion, None (`sceneLevel`, which also says why), on the
  scene's root as `data-motion`. Frames are measured with requestAnimationFrame only while there's something to
  measure: while the page scrolls (and `SCROLL_SAMPLE_MS`, 250 ms, after the last scroll event), during the
  settle, and for `OPEN_SAMPLE_MS` (3 s) after the screen opens with loops running; then the loop stops. An idle,
  healthy screen has no loop and no timer, and at None nothing is measured. A gap over `FRAME_BREAK_MS` (500 ms) is
  a pause (a hidden tab), not a slow frame.
- **Developer tools** → Journey scenes on slow devices: "Pretend slow frames on journey screens" (this device only,
  off unless switched on, `library-card:journey-slow`, separate from the book stack's switch: every measured frame
  counts as at least 40 ms, so about a second of scrolling lowers the motion a level) and what the last journey
  screen did this session (its level and why, the setting, this visit's cap, and when it was lowered; kept in
  memory, never stored).
- **Colours**: tokens only, `--journey-scene-*` in `src/theme.css` with light and dark (dusk) values; the art never
  holds a colour (`paint('…')` / `ink('…')` in `scenes/art.ts`). Text and dots over a scene sit on a backing
  (`--journey-scene-backing`: Change journey, the title block, stage labels, the start and finish rows, a ring round
  each dot), and the track's path is `--journey-scene-path`. Every scene journey's `--journey-*` colour has a dark
  value too (still 4.5:1 with white text). A unit test checks every token a scene uses has both values.
- **Accessibility**: the art is decorative (`aria-hidden`); the track keeps its labels. In phone landscape the scene
  fills the width behind the track, which stays a scrolling column.

### Adding the next scene

1. Add the journey to `SCENES` in `src/journeys/scene.ts`: its travel (px, ≤ 640: longer journeys usually want more)
   and the three factors (far < mid < near; 0.2 / 0.5–0.6 / 1 so far).
2. Write `src/screens/journeys/scenes/<Name>Scene.tsx`: a default-exported component taking `SceneArtProps`
   (`{ layer, finale }`, `scenes/art.ts`; `finale` is for its finale flourish, see "Finale") and
   returning that layer's SVG, every colour through `paint` / `ink`, positions through `at` (top/bottom % of the
   layer's height; things at the track's top end near the top of their layer, at the bottom end near its bottom).
   Mark looping pieces `scene-loop scene-loop--<kind>` (bob, bob-slow, drift, drift-back, drift-slow, rise,
   rise-slow, sway, sway-back, glimmer, glimmer-slow, blink, fall, fall-slow, pass, flicker), at most 15. Put
   the class on a whole `<svg>` (or a wrapping box), not on a shape inside one: that keeps each loop a transform
   or opacity change the browser can composite. `flicker` stretches an element from its top edge (the rocket's
   flame); a test checks every kind used has its CSS.
3. Add its lazy import to `SCENE_ART` in `src/screens/journeys/sceneArt.ts` (the journey screen and the finale
   share it), and its tokens (light and dark) to `src/theme.css`, plus a
   background colour for `.journey-scene--<id>` in `journeyScene.css` (shown while the art loads).
4. Add it to `ART` in `src/journeys/__tests__/sceneArt.test.ts` (loops, tokens only, both theme values).
5. Check it on a phone and a tablet, portrait and landscape, light and dark, at the start, middle and finish, with
   Motion and decoration Full / Reduced / None and with reduced motion.

## Paper art (since 1.54.0)

Journeys in cut paper: the journey screen, the finish and the celebration behind the card, at every length from 3 to 30
(the built-in, the standard ones, the household's own), looked up by `theme`, never by id (`PAPER_NAMES`, `isPaper` in
`src/journeys/paperThemes.ts`). All eight journeys are.

| Journey | Name | Track | Traveller | Payoff |
|---|---|---|---|---|
| Redwood Tree (1.54.0) | `redwood` | trunk and branches | a squirrel, hopping | leaps to the crown; butterflies burst out |
| Hot-Air Balloon | `balloon` | mooring chain | a balloon, gliding | the last tie slips; it floats up, other balloons round it |
| Ocean Deep | `ocean` | anchor chain, going down | a submersible, gliding | it settles by the anchor and its lamp lights the treasure chest |
| Rocket Through Space | `rocket` | chain in a space colour | a rocket, gliding | it lands on the new planet's top edge, where two aliens come up to greet it |
| Ladder to the Moon | `ladder` | a ladder, a coloured rung a book | an astronaut, climbing | it stands on the moon and plants a flag with an open book |
| Ocean Cliff | `cliff` | ledges left and right on a sea cliff | a puffin, hopping | it hops to the nest, where its mate and chick pop up |
| Rapunzel's Tower | `tower` | loose mossy stones up a tower | a frog, hopping | Rapunzel leans out of her window and gives it a tiny crown |
| Skyscraper | `skyscraper` | a tower, a floor a book, its windows lit once it's read | a window cleaner's cradle with the reader in it, gliding | it docks at the roof and the windows light up floor by floor |

- **Where**: `src/journeys/paperScene.ts` and `paperMoves.ts` (the arithmetic and the shape of a scene, pure, unit-tested), and in
  `src/screens/journeys/paper`: `PaperScenery.tsx` (the pieces: backdrop, track, traveller, what passes in front),
  `PaperJourney.tsx` (the journey screen), `PaperFinale.tsx`, `PaperPage.tsx` (`#/dev/<name>`), `pictures.ts` (loading and
  keeping), `usePaperFrames.ts`. Each journey is a folder: `<name>/scene.ts` (a `PaperScene`: where everything goes, no
  components), `art.ts` (its pictures' addresses) and the baked pictures. `loadPaper.ts` fetches only the one that's wanted.
- **Adding one**: draw `scripts/bake-journeys/<name>.mjs` (shared pieces such as the chain and clouds are in `parts.mjs`), add it to
  `SETS` in `bake.mjs`, write its `scene.ts` and `art.ts`, then list it in `PAPER_NAMES`, `loadPaper.ts` and
  `src/journeys/__tests__/paperArts.ts`. The tests, the dev page and the Developer tools button follow from those. Then remove its drawn
  scene.
- **Spacing**: `STEP`, 104 px a book. Below 8 books the gap widens (`gapFor`), so a short journey still passes through every height
  zone; Redwood keeps 104. Zones are shares of the way.
- **Going down** (Ocean Deep): the world's top is the start. `above` is the colour carried on up behind the title block; a wall that
  runs `on` to the bottom repeats from its cap; `edge` pins a piece to the view's side; the words are written over the traveller's head;
  and a short view's pan starts a little lower, where the traveller is. Its end has no label to see, only one to hear. Its dimming sheet in dark
  mode is thinner (`dim`): the deep is dark already.

What follows is said of Redwood; the others work the same way.

- **The tree is the track**: one segment per book (`STEP`, 104 px), branches on alternating sides. The page scrolls it.
  Each step is a row of one labelled list, with the plain track's own labels (`row` in `JourneyScreen.tsx`): the number
  on the trunk, the cover opposite the branch, the stage under it. A tree shorter than the screen stands on its bottom
  edge. In the landscape band the title block keeps its side column and the tree is in the middle of the rest.
- **The squirrel** wears the reader's avatar on a badge. It moves with the page and by hops: "Saved hops", below.
- **Back to front**: sky and forest (fixed; the forest slides one repeat and starts again), the tree, butterflies, the
  track, blurred close leaves, dark mode's one see-through sheet (`--paper-dim`: the art has one version), the title
  block. Butterflies pass behind the numbers and covers. What passes in front is hidden while off screen.
- **The finish** (`PaperFinale.tsx`) has its own section, "The finish". It zooms out to the whole tree in the wide forest;
  the journey screen itself doesn't zoom.
- **`#/dev/<name>`** (`#/dev/redwood`, `#/dev/balloon`): "Play finish" plays it from the chosen level and shows each part's average and slowest frame (the pan,
  the payoff, the zoom-out, "Well Done"), and the level each started and ended on.
- **Motion levels**: Full, No close passes, No ambient motion (parallax and hops only), Still. The Motion and decoration
  setting is the ceiling: Full; Reduced = No ambient motion; None = Still. A second of slow frames lowers it one level
  for that visit only, never back up. Reduced motion is always Still.
- **The slow limit is the paper scenes' own**: `PAPER_SLOW_FRAME_MS`, 30 ms average. At 30 books the G Pad averaged
  25.1 ms at Full and looked smooth, 17.0 ms Still (2026-12-26). The pile, the shelf and the drawn scenes keep
  `SLOW_FRAME_MS`, 22. "Pretend slow frames on journey screens" and "Last journey screen" (Developer tools) work here.
- **The pictures** are drawn as SVG by `scripts/bake-journeys` (`paper.mjs` the paper, `shapes.mjs` the shapes,
  `redwood.mjs` and the other journeys' files the pictures) and baked to WebP by **`npm run bake-journeys`** (`-- balloon` bakes one journey, `-- balloon/sky` one picture,
  `-- --svg` also writes the SVGs to `dev-dist/paper`). Run it after changing the art and commit
  `src/screens/journeys/paper/<name>`, with its `pictures.json`: the normal build never bakes. Two scales: 2 pixels per
  CSS px on screens over 1.6 (iPhone, iPad and the G Pad, which reported 560 KB, 21.5 MB decoded), else 1.5
  (`pictureScale`). What's behind the tree is baked at 1, close leaves at 0.5 and already blurred.
- **Repeating pictures** (`tile`) are drawn past their edges with their shapes coming round again, then their grain is
  blended into what the neighbour starts with, so they join without a seam. Wide sheets take no slanted gradient.
- **No CSS gradients** behind moving layers (they crashed the Chrome 103 emulator): the sky is a baked picture.
- **Loading and offline**: the pictures are fetched only when that journey's screen, its finish or the finish's pop-up opens, never with the app, the
  gallery, the hub or another journey, and they aren't precached. After that they're kept in the `journey-pictures`
  cache (cache-first, at most 300, `vite.config.ts`: room for all eight journeys in paper). On a device's first visit they can load before the service worker is
  in charge, so `pictures.ts` puts them in the same cache itself. Their file names hold a hash of the picture, so a
  changed one is fetched again after an update.
- **Failures**: a picture that can't load is a CSS background that doesn't show. Without the trunk or the crown, or
  without the chunk, the screen is the plain track (`onFail`, `ArtFailed.tsx`), tried again when it next opens.

### Saved hops (since 1.80.0)

On every paper journey a child makes the hops themself: one for each confirmed read this device hasn't hopped yet, which is
progress minus the seen step (`journeySeen.ts`). Progress, "books to go", completion and the finish never wait for them.

- **Where**: `src/journeys/savedHops.ts` (the count, and where the traveller is at each scroll position) and
  `src/journeys/travelDriver.ts` (following, hopping, queueing; the browser is passed in), both pure and unit-tested;
  `paper/useTraveller.ts` joins them to the page, `paper/HopButton.tsx` is the button.
- **The seen step** is the last one hopped to. It's written only as a hop lands, so leaving in the middle of one keeps it. With
  nothing stored the screen starts at the current progress with no hops; a journey started on this device is given 0
  (`JourneyGallery.tsx`). An undone read lowers it, with no hop, on the journey screen or at home.
- **Opening**: the last hopped step is in the middle, or as near as the page can go.
- **"Hop!"** (`.paper-hop`) stays in the bottom right corner with the number waiting, and goes with the last one. Tapping the
  traveller hops too. One tap is one step: the page glides with it, then the step takes its colour and its cover pops on. Quick
  taps queue. If the page is elsewhere it first glides back to the last hopped step. Moving the page during a hop lets go of it.
- **A step whose hop is waiting looks not done**: no colour, no cover, and screen readers hear only its number. They hear
  how many hops are waiting as the screen opens, and each landing.
- **Home**: the journey tag says "3 hops waiting!" in place of "8 of 15 books"; its label for screen readers says both. The
  scene itself shows the reader's progress.
- **Scrolling**: the traveller goes along its own path, level with the middle of the view, from Start to the last hopped step.
  Near an end the page can't centre it goes twice as fast, so it's at the very end when the page is. When the page stops
  (`SCROLL_IDLE_MS`) it settles on the nearest whole step; the page itself isn't moved. A page with under 12 px of scroll a step isn't followed.
- **Cost**: one transform a frame, straight to the traveller, and React hears only of a landing. The loop stops when it has settled.
- **Still** (reduced motion, Motion and decoration None, or slow frames): it stays at the last hopped step, and a hop lands at once.
- **Without the paper art** the plain track shows the reader's whole progress, with no hops; they're kept for next time.

### Home (1.72.0)

A child's home is one paper picture (`Hub.tsx`, `hub.css`): their journey's sky and its hero over a meadow, with
the bookshelf, the library, the book pile and their tags standing in it. **The places never move, from child to
child or journey to journey; only the sky and the hero change.**

- `homeScenes.ts` says what each journey shows, in the mock-ups' own numbers: `sky`, `hero` (one frame that moves and
  scales as one; `face` is the reader's), `horizon` (only Ladder to the Moon's rooftops) and `ground`. No journey, or
  one not in paper, has the balloon's sky without the balloon. The sky's colours are `--home-sky-*` in `theme.css`.
- `homeArt.ts` has every journey's pictures by "folder/name"; a home fetches only the 11 to 16 it shows, and they're kept
  as the journeys' own are. `PaperHome.tsx` draws them once they're all here. Until then, or for good without them,
  home is on a plain sky and grass.
- `hub.css` has where each place stands, at three sizes (docs/layout.md, "A child's home").
- The numbered steps are the last three they've read (four on a wide screen). The hero floats if its traveller does,
  except with reduced motion or Motion off.
- By night the scene dims (`--paper-dim`); the places and tags stay lit.
- The bookshelf, library, pile and tags are **stand-ins** for final art, all in `src/ui/standins` (its README says how
  to swap one).

## Children only (1.66.0)

Grown-ups see no journeys: no gallery or journey screen (App sends them Home), no "Pick a journey" after a
read, no finish. A journey a grown-up had going stays stored and synced, is not completed or celebrated,
and is there again if that reader is changed to a child.
