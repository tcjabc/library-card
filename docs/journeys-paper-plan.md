# Paper journeys: the plan

Approved 2026-12-26. Built so far (for 1.55.0): the finish flow, on Redwood, and the shortest journey of 5
books. The seven journeys are being built on the branch `paper-journeys`, one commit each: Hot-Air Balloon is in 1.56.0, Ocean Deep in 1.57.0, Rocket in 1.58.0, Ladder to the Moon in 1.59.0, Ocean Cliff in 1.60.0, Rapunzel's Tower in 1.61.0. It covers cut-paper versions of the
seven journeys that still have their old art, a new finish flow, and a shortest journey of 5 books.
Redwood Tree is already in paper (1.54.0; `docs/journeys.md`, "Paper art").

The design is complete. Stills of all seven journeys (start, middle and finish at 390x844, 15 books) and
of the "Well Done" star screen were approved on 2026-12-26. The next step is building, in the order at
the end.

## Shared by all seven

- **Style:** Redwood's Storybook cut paper, with its own colours. No restyling.
- **Layers, back to front:** sky, two background layers, the track, passers-by, numbers and covers
  with the traveller, then large blurred close things. That is Redwood's layer count, and the G Pad
  (the minimum device) has little to spare: 25.1 ms a frame against a 30 ms limit.
- **Passing in front:** blurred close things are large and infrequent. Other passers-by are sharp.
- **Lengths:** every journey is designed for 5 to 30 books. Existing 3 and 4 book journeys must
  still look right (see "Shortest journey").
- **Spacing:** 104 px a book. Below 8 books the even gap widens, so a short journey still passes
  through every height zone.
- **Height zones** are shares of the journey, not fixed heights.
- **Traveller:** starts at rest, moves once per new book and ends at the destination. The page
  scrolls without it.
- **Motion levels:** Redwood's four (Full, No close passes, No ambient motion, Still).
- **Zoom-out:** the whole route, with simple pieces repeated to fill the screen. The traveller keeps
  a minimum size.
- **Size:** each journey stays within Redwood's test limits, 700 KB and 26 MB decoded. The sizes
  below are guesses until the first bake.
- **Offline cache:** `journey-pictures` holds 300 pictures (60 before 1.56.0), room for all eight journeys.
- **Shared pieces:** one chain shape (Balloon, Ocean Deep, Rocket); stars and satellites (Ladder,
  Rocket); clouds and birds; the finish stars (all eight).

## The seven journeys

### Hot-Air Balloon (about 450 KB)

- **Traveller:** a balloon, its basket level with the current number, the reader's avatar in it.
- **Steps:** links of a mooring chain.
- **Zones:** fields, low cloud, thick cloud, birds, clear high sky.
- **Layers:** hills, far clouds, near clouds.
- **Passers-by:** birds, a kite and small balloons. Close: a large blurred cloud.
- **Start:** tied to a peg in a meadow.
- **Finish:** the last tie slips and it floats free above the clouds, other balloons rising round it.
- **Zoom-out:** patchwork fields below, cloud bands above.
- **Risks:** see-through clouds are slow to draw, so they are solid paper.

### Ocean Deep (about 600 KB, goes down)

- **Traveller:** a submersible bobbing by the current number, the reader's avatar in its window.
- **Steps:** anchor chain links.
- **Zones:** open water for the first quarter, a side shelf with kelp, then a darkening trench to the
  seabed. Kelp only on the shelf and the seabed.
- **Layers:** light rays, far rock, trench walls.
- **Passers-by:** dolphins and turtles, then glowing jellyfish and squid. Close: a fish shoal, later
  a rock edge.
- **Start:** the research vessel lowers the submersible.
- **Finish:** it settles by the anchor and its lamp lights a treasure chest in the kelp.
- **Zoom-out:** a slice through the sea, the ship on top and the trench in the middle.
- **End label:** none, only the stage label "Sea floor" at the last book. Screen readers still hear the end.
- **Risks:** the first paper journey to run downwards. Dark mode needs a lighter dimming sheet.

### Rocket (about 500 KB)

- **Traveller:** a rocket, the reader's avatar in its window.
- **Steps:** chain links in a space colour.
- **Zones:** atmosphere for about the first third (to book 5 of 15), orbit, UFOs, asteroid belt, meteors and planets.
- **Layers:** stars, distant planets partly off screen, asteroids.
- **Passers-by:** a UFO, meteors and a satellite. Close: a large blurred asteroid.
- **Start:** a launchpad with a gantry.
- **Finish:** it passes in front of the new planet and lands upright on its top edge, where two small
  aliens greet it.
- **Zoom-out:** Earth's curve below, planets and belt across, the new planet on top.
- **Risks:** at 5 books the atmosphere is under two steps.

### Ladder to the Moon (about 500 KB)

- **Traveller:** an astronaut with two climbing poses, the reader's avatar looking out of the helmet.
- **Steps:** a thicker, coloured rung per book, with plain rungs between.
- **Zones:** rooftops, birds and clouds, leaving the atmosphere, satellites and a space station, the
  moon.
- **Layers:** town or stars, clouds, the ladder.
- **Passers-by:** birds, a satellite and shooting stars with trails. Close: a blurred cloud, low down
  only.
- **Start:** at the house's front door.
- **Finish:** the ladder hooks over the moon's top edge; the astronaut stands on top and plants a
  flag with an open book on it.
- **Zoom-out:** a sleeping town below, the ladder rising to a big moon.
- **Risks:** thin rungs may shimmer zoomed out, so that view needs a simpler ladder.

### Ocean Cliff (about 650 KB)

- **Traveller:** a puffin that hops, with the cream cut edge Redwood's squirrel has and the reader's
  avatar on a badge on its tummy.
- **Steps:** alternating ledges in the rock.
- **Zones:** waves and spray, then loose bands of boobies, gannets and gulls. (Goats are kept for a
  future mountain journey.)
- **Layers:** sea and sky, far sea stacks, the cliff face.
- **Passers-by:** those birds, with a gannet diving now and then. Close: blurred spray low down,
  grass near the top.
- **Start:** a wave-washed rock beside an arch. No beach.
- **Finish:** the nest just below the clifftop, where a mate and chick pop up. A lighthouse
  stands on the clifftop above.
- **Zoom-out:** a long headland with arch, stacks and a clifftop lighthouse.
- **Risks:** probably the heaviest: the rock face is large and mustn't look repeated.

### Rapunzel's Tower (about 550 KB)

- **Traveller:** a frog that hops, with the same cream cut edge and tummy badge as the puffin.
- **Steps:** loose stones within the tower's sides. They are rectangles in the wall stones' shape,
  proportions and colours, a bit larger to hold the number. Only two things set them apart: moss on
  top, and a small drop shadow that follows the stone's bottom edge and touches it. No wall stone
  shows right behind one. The frog's starting stone is the same.
- **Zones:** meadow, treetops, ivy, open sky, the window.
- **Layers:** hills with a distant castle, treetops, the tower.
- **Passers-by:** bluebirds and petals. Close: a blurred leafy branch.
- **Start:** beside a door that is chained shut and overgrown, with the "Tower door" label next to it.
- **Finish:** the frog lands on the sill and Rapunzel gives it a tiny crown.
- **Zoom-out:** forest and hills round the tower.
- **Risks:** hair down the whole tower would be too large to sway smoothly. It hangs from the window
  for two or three steps and sways as one piece.

### Skyscraper (about 400 KB)

- **Traveller:** a window-cleaning cradle, the reader's avatar in it, gliding up its cables with no
  sway.
- **Steps:** one floor per book, and the whole floor lights up.
- **Zones:** street, neighbouring rooftops, above the city, the roof. The sky darkens from dusk to night
  on the way up, so the lit floors stand out.
- **Layers:** far skyline, near buildings, the tower.
- **Passers-by:** pigeons, a helicopter and a plane with a banner. Close: a blurred crane hook.
- **Start:** the cradle at street level by the lobby, with "The lobby" label next to the doors.
- **Finish:** it docks at the roof and every window lights in a wave.
- **Zoom-out:** a city skyline with random lit windows.
- **Risks:** many lit windows are slow, so only about six change at once. Some show
  silhouettes: people, cats, plants and lamps.

## The finish flow

Built for 1.55.0, on Redwood (`docs/journeys.md`, "The finish").

1. **Not on the journey screen when it finishes:** a pop-up offers "See the finish" or "Later". The
   art loads while it shows. On the journey screen there is no pop-up: the finish starts at once. With
   several waiting, the oldest comes first.
2. **After "Later":** the hub's journey tile says "See your finish!" and the pop-up asks again at the
   next sign-in. A new journey can start meanwhile.
3. **On arrival:** a pan from start to finish with the traveller riding along (3 to 6 s by length),
   the journey's payoff (2 s), the zoom-out (1.5 s), "Well Done" in twinkling stars (2.5 s), then
   today's medal pop-up. About 9 to 12 s in all. The payoff is each journey's **Finish** above.
   Redwood's (agreed 2026-12-26): the squirrel leaps to the very top of the crown and butterflies burst
   out round it (pictures it already has).
4. **Every new finish can't be skipped the first time it plays on a device.** That is per finished
   journey, not per journey type: a second Redwood finish plays in full too. It has played once the medal
   shows; if it comes up again after that (the app was closed before "Next"), it can be skipped.
5. **The star screen:** the zoomed-out scene fades to dusk, so the stars show on pale skies too. "Well"
   over "Done" is written in gold and white stars, some twinkling. The traveller stays brightly lit, and
   loose stars keep to the open sky.
6. **Leaving part-way:** taps don't skip it. Back still leaves, but the finish isn't marked as seen
   and plays again. Hiding the app pauses it.
7. **Reduced motion:** no pan, hops or twinkle. Still pictures of the finish and of the zoom-out with
   "Well Done", then the medal, with a Next button throughout.
8. **Slow devices:** close things go first, then ambient motion. The lowest level cuts to those
   stills.
9. **Art missing or offline:** it waits up to 5 s, then shows the plain celebration.
10. **Journeys not yet in paper:** they get the pop-up and keep today's finale, skip and 800 ms art wait.

**Main risk, checked 2026-12-26:** the G Pad ran a 30-book pan and zoom-out at about 17 ms a frame, at Full.

## Shortest journey: 5 books

Built for 1.55.0.

Ships with the finish flow release, **as its own commit**. New lengths run from 5 to 30 on every
journey; only the places where a length is chosen change.

- **Change:** starting a journey (`StartJourneySheet.tsx`), Our journeys
  (`src/grownups/journeys/customJourneyRules.ts`, used by `CustomJourneyForm.tsx`) and posters
  (`PostersSection.tsx`). Add a separate constant for the shortest length offered, so it can't be
  confused with the data rule. Any text there that says 3 changes with it.
- **Leave alone:** `MIN_CUSTOM_JOURNEY_STEPS` stays 3. The data store, backup and sync schema all
  check it, and raising it would reject existing journeys.
- **Existing 3 and 4 book journeys** must still load, sync, restore from a backup, display, finish
  and print. Editing a household's own one still allows its current length and up. Posters for the
  household's own journeys keep each journey's own length.
- **Developer tools** ("Play finale") still allow 3 and 4, to test those journeys.
- **Tests:** a new 3 or 4 is refused in all three places; an existing 3 and 4 passes every check
  above.

## Stage labels that change

| Journey | New labels |
| --- | --- |
| Ocean Deep | Open water, Into the trench, Sea floor |
| Ocean Cliff | Crashing waves, Seabird ledges, Windy heights, The puffin nest |
| Rapunzel's Tower | "Winding stairs" becomes "Mossy stones"; "Tower room" becomes "Rapunzel's window" |
| Ladder to the Moon | "Moon dust" becomes "Past the space station" |

Each change ships with that journey's release. Labels not listed stay as they are, as do Hot-Air
Balloon's, Rocket's and Skyscraper's.

Ocean Deep's first label also moves: "Open water" goes a quarter of the way down, where the open water
ends (book 4 of 15, now book 6). Only where the label sits changes, not the journey's length.

Two labels sit beside what they name, at the bottom, instead of at their book: Rapunzel's "Tower door"
(book 3 of 15) and Skyscraper's "The lobby" (book 4 of 15).

## Release order

1. The finish flow, on Redwood, with the 5-book change as its own commit
2. Hot-Air Balloon
3. Ocean Deep
4. Rocket
5. Ladder to the Moon
6. Ocean Cliff
7. Rapunzel's Tower
8. Skyscraper
