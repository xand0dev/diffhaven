# Feature Specification: Real Water

**Feature branch**: `004-real-water` · **Created**: 2026-12-24 · **Status**: Published
**Builds on**: [002-sail-the-harbour](../002-sail-the-harbour/spec.md), [003-detail-the-harbour](../003-detail-the-harbour/spec.md)

## Why

The author tried the boat and called it the weakest thing in the picture: a toy hull on water that looked like a
pattern. The ride is the first thing a visitor chooses, so the boat and the water have to be the best part of the
scene.

## User stories

### US1. Water that behaves like water (P1)

**Accepted when**

1. Waves have crests, troughs and small ripples riding on them, and they never repeat visibly from the helm.
2. The city, the lamps and the sky lie in the water as long broken streaks. Near a wall the picture is sharp, and it
   breaks up with distance from it.
3. The boat leaves a real wake: a bow wave, a spreading V, a churned track and foam that thins out and dies. The wake
   meets the wind waves and rocks nothing it does not reach.
4. Night, sunrise and rain are three different waters.

### US2. A boat worth taking (P1)

**Accepted when**

1. The boat is a mahogany runabout: varnished planks with seams, a chrome stem and rails, a raked windscreen,
   stitched seats, a wheel, gauges and lamps under the stern.
2. Varnish and chrome reflect the actual city around the boat, and the reflection moves as the boat moves.
3. The boat lies in the water. No water shows inside the hull, and the hull rises and trims with speed and waves.

4. Taking the boat gives a free run. It waits near its pier with open water before the bow and no bridge between it
   and the eye.

### US3. The same smoothness (P1)

**Accepted when** the scene keeps the frame budget of 003, and a machine without a GPU gets a plainer surface instead
of a slower one.

## Requirements

- **FR-401** No downloaded models, textures or recordings and no new runtime dependency.
- **FR-402** Waves and wake are simulated from physical relations and not painted. They are scenery, and the legend
  says so.
- **FR-403** Waves come from a fixed seed, so the same moment of the same city looks the same.
- **FR-404** Every new cost has a step on the quality ladder and disappears on the lowest one.
- **FR-405** When the camera is far from the boat, the wake and the reflections on the hull are not computed.

## Success criteria

- **SC-401** On the reference laptop at 1440×900 and pixel ratio 2 the median frame stays under 16.7 ms while sailing
  in the demo and in `vitejs/vite`.
- **SC-402** At most 220 draw calls for a frame. About a third of them are small passes of the wave transforms, each one
  triangle; since 008 there are half as many of these.
- **SC-403** On a software renderer a frame costs no more than it did before 003.
- **SC-404** All journeys of 001, 002 and 003 still pass.
