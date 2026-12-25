# Feature Specification: Sicily by Day

**Feature branch**: `008-sicily-by-day` · **Created**: 2026-12-25 · **Status**: Built, in review
**Builds on**: [005-rebuild-in-blocks](../005-rebuild-in-blocks/spec.md), [004-real-water](../004-real-water/spec.md)

## Why

The author asked for a bright look: the feeling of racing along Italy, along Sicily, in a boat, with vivid nature and
houses that have a mood. The two looks so far are a night and a black void. Many visitors open the page by day, and a
bright picture is also the one that explains itself fastest in a link preview.

## User stories

### US1. The same city under a southern sun (P1)

I press a button and the harbour is rebuilt around me: plastered houses with green shutters, tiled roofs, lemon trees,
umbrella pines, a volcano behind the town.

**Accepted when**

1. Each look has a button that says what it will do. It works by keyboard and touch on the first screen, in the city and
   at the helm.
2. Every building, bridge, pier, name and door stands where it stood. Kinds of files are told apart by outline, and the
   buildings of the last commit are marked on their roofs.
3. The sun casts shadows of houses, trees and people on streets, walls and water. Shade is cool and never black.
4. The place, the open file, the history and the address do not change.

### US2. The ride (P1)

**Accepted when**

1. The water is clear. Near the quays I see sand, weed and the foot of the wall, farther out it turns from turquoise to
   deep blue.
2. The boat throws its shadow on the bottom, so that in the shallows it seems to float in the air.
3. Light plays on the sand, on the quay walls and on the hull. Towards the sun the waves glitter.
4. The wake is white, and the boat rides the same waves as in the other looks.

### US3. The same meanings (P1)

**Accepted when**

1. One colour, the magenta of bougainvillea, marks the open house, the chosen path, the course and an answer. Nothing
   else in this look is magenta.
2. Columns and arcs of an answer are readable against a bright sky, and the rest of the city steps back.
3. The interface has light panels with dark text, with at least the contrast of the other looks.
4. The legend explains the look that is on and says what is scenery.

### US4. Hours of its own (P2)

**Accepted when** the look offers noon, golden hour and a sun shower with a rainbow in place of night, sunrise and
rain, and changing the look keeps the visitor at the same place in the list.

## Requirements

- **FR-801** The look satisfies the theme contract. It decides no position.
- **FR-802** No downloaded assets, no new dependency, no request to GitHub.
- **FR-803** Shadows of what stands still are drawn when the sun has moved, not in every frame.
- **FR-804** Weak devices keep the colours, the shadows of houses and the turquoise water, and give up what lies beneath it.
- **FR-805** The look opens directly with `?theme=sicily`.
- **FR-806** Laundry, flowers, trees, boats, the volcano and its smoke are scenery, and the legend says so.
- **FR-807** Sound follows the look: waves, cicadas, gulls, a far bell and a plucked melody of our own.

## Success criteria

- **SC-801** At most 220 draw calls and a median frame under 16.7 ms at 1440×900 and pixel ratio 2 on the reference
  laptop, in the demo and in `vitejs/vite`, on foot and at the helm.
- **SC-802** Harbour and blocks give the same frames as before, and the first script of the page does not grow by more
  than 1 kB.
- **SC-803** Returning to the demo again and again, and changing looks in a circle, leaves the number of geometries and
  textures where it was.
- **SC-804** All journeys of 001 to 006 pass in this look.
- **SC-805** A change between any two of the three looks holds the picture no longer than 005 allows: one frame of up to
  300 ms and one of up to 120 ms, in the demo and in `vitejs/vite`.
