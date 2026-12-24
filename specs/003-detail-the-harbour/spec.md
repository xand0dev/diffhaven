# Feature Specification: Detail the Harbour

**Feature branch**: `003-detail-the-harbour` · **Created**: 2026-12-24 · **Status**: Published
**Builds on**: [002-sail-the-harbour](../002-sail-the-harbour/spec.md)

## Why

From above the harbour holds together. From the boat, three metres from a quay, walls were flat and windows were
painted on. The author asked for a place that stays rich at arm's length, and for an interface without habits that
come from templates.

## User stories

### US1. A town that survives a close look (P1)

**Accepted when**

1. Windows have depth: frame, sill, curtains and a room that shifts as the visitor passes.
2. Walls, quays, paving and bridges show their material: brick, stone, plaster, planks, weed at the water line.
3. Quays carry things people use: lamps, benches, bicycles, cargo, cafés, trees, ladders, fenders, boats.
4. The horizon is a real place: mountains, a far shore, a ferry on its way.

### US2. Names in the city (P1)

**Accepted when**

1. A building carries the name of its file, and a terrace the name of its folder, readable from the boat.
2. Names are data. They are drawn as pictures of text and never as markup.

### US3. An interface that belongs here (P1)

**Accepted when**

1. The landing page has one main action. "Take the boat" is attached to the boat itself.
2. At the helm the visitor sees a chart, the speed and the metres to go, and the hint for keys leaves once it was used.
3. Every control has a visible focus for keyboard users, a name for screen readers and at least 44 px on touch screens.
   Links inside a line of source keep the height of the line.

## Requirements

- **FR-301** No downloaded models or textures and no new runtime dependency. Everything is built in code.
- **FR-302** The same snapshot gives the same details. Variation comes from the seed of the parcel or the island.
- **FR-303** Small things are instanced, drawn only near the visitor and left out of the mirror.
- **FR-304** Details never cover a door, a seam, a name or the way of the boat.
- **FR-305** The legend keeps saying which part is scenery.

## Success criteria

- **SC-301** On the reference laptop at 1440×900 and pixel ratio 2 the median frame stays under 16.7 ms on the demo
  and on `vitejs/vite`.
- **SC-302** At most 125 draw calls for a frame, the mirror included.
- **SC-303** All journeys of 001 and 002 still pass.
