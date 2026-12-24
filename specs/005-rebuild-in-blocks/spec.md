# Feature Specification: Rebuild in Blocks

**Feature branch**: `005-rebuild-in-blocks` · **Created**: 2026-12-25 · **Status**: Verified locally
**Builds on**: [004-real-water](../004-real-water/spec.md)

## Why

The author's own [profile page](https://github.com/xand0dev) has a strong look: a black void, brushed steel cubes, one
red, falling digits. The author asked for a button that turns the whole harbour into that world while one sits in the
boat, and back.

## User stories

### US1. The city is rebuilt around me (P1)

At the helm I press a button. The change starts under the boat, takes the streets apart cube by cube, and the new city
grows behind its edge.

**Accepted when**

1. The button is on the first screen, in the city and at the helm, works by keyboard and touch, and says what it will do.
2. The change starts at the boat when there is one in view, otherwise at the place the camera looks at.
3. The boat keeps its course and speed, and the helm, the search, the buildings and Back work during the change.
4. The same button brings the harbour back in the same way.
5. The place, the open file, the history and the address do not change.

### US2. The same city in another material (P1)

**Accepted when**

1. Every building, bridge, pier, lamp, name and door stands where it stood. Kinds of files are still told apart by
   outline, and the last commit is still marked on the roofs.
2. Red marks habitation and the chosen path, as amber does in the harbour. People are red cubes; the boat, the course
   and the seam of an open file are red.
3. The water is a field of steel columns that moves with the same swell and carries the same wake.
4. Night, sunrise and rain differ. In the rain the digits fall thick.
5. The interface takes the colours of the look, and the legend explains the look that is on.

### US3. No price for those who do not press it (P2)

**Accepted when** the harbour costs the same as before, nothing of the second look is built before the button is
pressed, and a finished change leaves nothing of the first look in memory.

## Requirements

- **FR-501** Both looks come from the same layout, simulation and `wind`. A look decides no position.
- **FR-502** One accent for each look, with the same meaning.
- **FR-503** Under `prefers-reduced-motion`, and on the lowest quality tier, the change is a cut.
- **FR-504** Pressing again during a change starts from the look that was coming. The last press wins.
- **FR-505** No downloaded assets, no new dependency, no request to GitHub.
- **FR-506** Falling digits and digits on walls are scenery, and the legend says so.

## Success criteria

- **SC-501** During a change at most two frames are longer than 50 ms on the reference laptop at 1440×900 and pixel
  ratio 2: the one in which the new city is built, up to 300 ms, and the first one in which it is drawn, up to 120 ms.
  Both come before the edge leaves the boat.
- **SC-502** In blocks the median frame stays under 10 ms in the demo and in `vitejs/vite` on the same laptop.
- **SC-503** All journeys of 001 to 004 still pass.
