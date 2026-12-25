# Tasks: Sicily by Day

A box is ticked only after its check has run.

## Ground work

- [x] T801 Hours per look in the state, the controller, the stage and the theme contract · **Checked**: unit tests: every look has three hours, a change of look keeps the place in the list, an hour of another look is answered with the first of its own
- [x] T802 Parameters with the harbour's values as defaults: moods, ground geometry, water, people, course, signals · **Checked**: types; T803
- [x] T803 Harbour and blocks give the same frames as before T802 · **Checked**: frames of both looks from fixed eyes, before and after. They differ where the shared boat was mended (T827), and in walkers, who no longer step over the railings of bridges
- [x] T804 [FR-805] The look travels apart from the scene · **Checked**: unit tests: nothing changes until a look is here, and a failure changes nothing; the first script is 1.4 kB smaller than before, because the voice travels apart too

## Light and place

- [x] T810 Palette, hours, daylight · **Checked**: frames of noon, golden hour and shower on the first screen, in the city and at the helm
- [x] T811 Shadow maps and openness · **Checked**: frames of streets at noon and in the golden hour; the finer picture gives the same frames with and without what cannot reach it
- [x] T812 Sky, clouds, rainbow · **Checked**: frames of all hours; the title stands on clear sky at 1440 and 1920 px
- [x] T813 Coast: volcano, hills, villages, stacks, yachts · **Checked**: frames in four directions and from above
- [x] T814 Water: depth, bottom, absorption, caustics, glitter, foam, shadow of the boat · **Checked**: frames at the berth, under way, over the shallows, against the sun

## City

- [x] T820 Architecture of the five kinds · **Checked**: unit tests: every design stays inside its parcel and ends at the planned height, each kind has designs of its own
- [x] T821 Walls, windows, shutters, doors, name plates · **Checked**: frames of a street and of open doors; names are read from the quay
- [x] T822 Ground, quays, bridges, piers · **Checked**: frames from the street and the water
- [x] T823 Trees and plants · **Checked**: close frames of each; unit test: nothing grows on a street or before a door
- [x] T824 Things: pots, laundry, umbrellas, scooters, boats, stalls, lamps · **Checked**: the same unit test, and that the same city is furnished in the same way
- [x] T825 People in summer clothes with shadows, the boat in the sun · **Checked**: close frames of walkers and of the helm
- [x] T826 Plant in bloom, path of petals, course, flags, columns and arcs by day · **Checked**: frames of a chosen house, a journey, a course and the answer to a pull request
- [x] T827 Repairs that all looks share: the name on the transom can be read, the hull has a lining, hats and skirts of walkers no longer vanish · **Checked**: frames in the harbour

## Interface

- [x] T830 Buttons for three looks, light panels, hours, legend, `?theme=sicily` · **Checked**: browser tests; frames at 1440, 390 and 320 px; text on panels has a contrast of at least 4.5
- [x] T831 Sound by day · **Checked**: rendered without a loudspeaker: strings are in tune within a tenth of a cent, three hours lie between -21.6 and -19.9 LUFS, nothing clips; unit tests of the tune. Not judged by ear
- [x] T832 Names of folders stay clear of the search and the buttons, in every look. Pins did, names did not · **Checked**: a browser test that fails without the repair

- [x] T833 [SC-805] A press on "Sicily" does not freeze a large project. Every place for a pot or a table was compared with every house, street and door of the city; now only with what is near. The shade in the boat, the depth of the water and the seeds of the waves are worked out faster too · **Checked**: in `vitejs/vite` the longest frame of the change went from 1.17 to 0.23 s. Ten real projects are furnished exactly as before; boat, depths and seeds are the same to the last bit. Unit tests compare the index with a look at everything

## Proof

- [x] T840 Browser tests on a GPU and in CI mode; all journeys of 001 to 006 in this look · **Checked**: 52 pass on a GPU. With Sicily as the look that opens first, the suite of that day passed too, but for two tests that name the hours of the harbour. Two tests had to learn patience on the hosted runner, which draws one frame a second
- [x] T841 Frames of the landing, street, helm, answer, all hours and a phone looked at · **Checked** at 1440 and 1920 px, at 390 and 320 px, and in a film of 26 seconds that the readme showed at the time
- [x] T842 Budgets measured: draw calls, frame times, memory, script size · **Checked**: see below
- [x] T843 Constitution 1.4.0, theme contract, status, roadmap, readme · **Checked**: the readme as GitHub renders it, light, dark and on a phone; no picture is missing
- [x] T844 Published and checked at the live address · **Checked** on 2026-12-25 for `fe583c9`: the change into Sicily, blocks and back, an import followed and Back, the demo pull request, three hours at the helm with at most 199 drawings a frame, a phone viewport, `excalidraw/excalidraw` and `sindresorhus/ky#873` with three requests each

## Measured

On an Apple M5 Pro at 1440×900 and pixel ratio 2, without a frame limit, at the highest quality. Milliseconds a frame,
median and 95th percentile.

| | Demo | `vitejs/vite` |
|---|---|---|
| City from above | 13.4, 14.6 | 13.2, 14.6 |
| At a door | 5.9, 6.4 | 6.4, 7.7 |
| At the helm, noon | 11.4, 12.8 | 14.0, 16.9 |
| At the helm, golden hour | 11.1, 12.3 | |
| At the helm, sun shower | 12.2, 13.6 | |

- At most 204 drawings in any frame of the demo at the helm, changes of the hour included. Single frames of up to 33 ms
  still occur; what they wait for has not been found.
- The longest frame of a change of look, in ms, in the demo and in `vitejs/vite`: harbour to Sicily 183 and 233, back 117
  and 150, blocks to Sicily 200 and 267, back to the harbour 150 and 167, harbour to blocks under 34 and 83. No change has
  more than one other frame over 50 ms, and that one has 67.
- After four visits to another project and three rounds through the looks the graphics card holds as many shapes and
  textures as after the first.
- The first script has 111.3 kB, compressed, as before. Sicily has 65.1 kB and the sound 4.7 kB; both are fetched later.
- Without a graphics card, on the processor of the same laptop, the harbour runs at 13 to 20 frames a second and Sicily at
  6 to 9.
