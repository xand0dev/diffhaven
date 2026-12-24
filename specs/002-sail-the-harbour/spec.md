# Feature Specification: Sail the Harbour

**Feature branch**: `002-sail-the-harbour` · **Created**: 2026-12-24 · **Status**: In progress
**Builds on**: [001-follow-import-city](../001-follow-import-city/spec.md)

## Why

The author asked for a new way to move: a boat on water that looks real, through a harbour with a strong mood
of its own. In 001 water is a backdrop between islands. Here it becomes the main road. Folders are islands, so
the straight way from one folder to another *is* across the water.

## User stories

### US1. Take the boat (P1)

A visitor sees the city, presses "Take the boat" and holds the helm of a wooden launch. The boat has weight:
it gathers way, leans into a turn, drifts, rides the same waves that the eye sees and leaves a wake that
spreads and comes back from the quays.

**Accepted when**

1. From the city, one press (mouse, touch or keyboard) puts the visitor behind the helm within 5 seconds.
2. W/A/S/D, arrow keys and an on-screen pad steer. Dragging the scene looks around, the wheel changes distance.
3. The boat cannot pass through quays, piers or bridge pillars and always gets free again.
4. Escape, the browser's Back and the on-screen Back all return to where the visitor was.

### US2. Sail to a file (P1)

The visitor picks a destination: an import of the file just read, a search result or a building. Lanterns light
up on the water along the way. The boat follows them by itself until the visitor touches the helm. At the pier
the visitor moors and reads the file.

**Accepted when**

1. A course to any reachable island keeps to the water and passes bridges only through the middle span.
2. Steering switches the autopilot off; one press switches it on again from any place.
3. Near the pier the interface offers to moor. Mooring opens the destination, or the list of files of that island
   when no destination was chosen.
4. The address carries the destination: `#/demo/v1?file=…&sail=1` restores the voyage after a reload.

### US3. A harbour worth staying in (P1)

Moonlight lies on the water, windows stretch into long broken reflections, a lighthouse sweeps the mist, a
faint northern light hangs over the roofs. The visitor can change the hour and the weather, and can switch on the
sound of the harbour.

**Accepted when**

1. Water reflects the real buildings, not an invented picture, on the two upper quality tiers.
2. Three moods exist: night, dawn and rain. The change is a slow transition, not a cut.
3. Sound is generated in the page, starts only after a press, and is silent when the tab is hidden.
4. Amber still means habitation and the chosen way. The sky and the moon stay cool.

## Edge cases

- Reduced motion: choosing a destination places the boat at the pier with a cut; manual steering stays possible.
- No WebGL2: the boat is not offered. A link with `sail=1` opens the file or the city as text.
- A destination on an island without a reachable pier: the interface says so and leaves the helm to the visitor.
- A destination that is missing in this commit: same notice as in 001, sailing without a course.
- Weak device: waves, wake and mirror fall back in steps; helm, course and mooring never degrade.

## Requirements

- **FR-201** Sea height is one pure function of place, time and swell. The boat and the drawn surface share it.
- **FR-202** Boat motion runs in fixed steps with no clock, randomness or rendering inside.
- **FR-203** The course is a pure function of the plan and two places.
- **FR-204** Sailing never sends a request to GitHub until a file is opened.
- **FR-205** The legend names the boat, the lights on water, weather and northern light as scenery.
- **FR-206** No new runtime dependency, no downloaded textures, models or recordings.
- **FR-207** Position of the boat never passes through React state; the interface hears about changes a few times
  per second at most.

## Success criteria

- **SC-201** On the reference laptop at 1440×900 and pixel ratio 2, sailing keeps a median frame of 16.7 ms.
- **SC-202** From the open demo to a moored file: at most two presses with the autopilot.
- **SC-203** All journeys of 001 still pass their browser tests.

## Out of scope

Other players, scores, collisions with traffic, saved voyages, recorded music.
