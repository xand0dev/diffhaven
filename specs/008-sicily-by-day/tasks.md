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

## Proof

- [ ] T840 Browser tests on a GPU and in CI mode; all journeys of 001 to 006 in this look
- [ ] T841 Frames of the landing, street, helm, answer, all hours and a phone looked at
- [ ] T842 Budgets measured: draw calls, frame times, memory, script size
- [ ] T843 Constitution 1.4.0, theme contract, status, roadmap, readme
- [ ] T844 Published and checked at the live address
