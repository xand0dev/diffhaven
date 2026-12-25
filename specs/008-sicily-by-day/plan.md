# Implementation Plan: Sicily by Day

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Decisions

**Sunlight first.** What makes a place southern is hard sun and cool shade. The city does not move, so its shadows are
drawn into depth maps once for each hour: one map for the whole city and a finer one around the eye that follows it in
steps. Sky light is not a constant either: a small texture holds how much sky each place of the plan sees at four
heights, so alleys and courtyards are darker than squares.

**Water with a bottom.** The surface is the one of 004: the same spectrum, mesh, wake and mirror. New is what lies under
it. A texture with the distance to the nearest quay gives the depth. A refracted ray finds the bottom or the foot of a
wall, light is absorbed on the way there and back, and the caustics come from the same waves: a grid of rays is bent by
the slopes and lands on a tile, where crowded rays are bright.

**Houses out of moulds and a wall shader**, as in the harbour. Shutters, frames, cracks and the shade in a window recess
are computed; roofs, cornices, arches, balconies and stairs are geometry, because the outline is what the eye reads.

**Bougainvillea is the accent.** The seam of a façade becomes a climbing plant in bloom, the path a carpet of petals,
the course a row of paper lanterns in the same colour.

**Hours belong to a look.** `Mood` grows by `noon`, `sunset` and `shower`. A table in the application state says which
hours a look has. A theme that is asked for an hour of another look answers with its first one.

**Reuse without a second harbour.** What has no look of its own is imported from `harbour/`: spectrum, wake, mirror,
hull, moulds, names, plan. What has one, but differs only in colours, gets them as a parameter with the harbour's value
as the default. Everything else is new and lives in `sicily/`.

## Structure

```text
src/scene/themes/sicily/index.ts        the look, put together
src/scene/themes/sicily/palette.ts      colours of plaster, tiles, shutters, sea and leaves
src/scene/themes/sicily/hours.ts        noon, golden hour, sun shower
src/scene/themes/sicily/daylight.ts     sky, sun, shade and air for every shader
src/scene/themes/sicily/shade.ts        shadow maps of what stands still
src/scene/themes/sicily/openness.ts     how much sky a place sees
src/scene/themes/sicily/shoals.ts       distance to the shore and depth
src/scene/themes/sicily/caustics.ts     light on the bottom
src/scene/themes/sicily/sea.ts          the water
src/scene/themes/sicily/clouds.ts       clouds, drawn once for each hour
src/scene/themes/sicily/sky.ts          the dome, the sun, the rainbow
src/scene/themes/sicily/coast.ts        the volcano, hills, villages and stacks in the sea
src/scene/themes/sicily/houses.ts       buildings and their seam
src/scene/themes/sicily/architecture.ts outlines of the five kinds
src/scene/themes/sicily/stucco.ts       walls, windows, shutters, doors
src/scene/themes/sicily/ground.ts       limestone, sand joints, gardens
src/scene/themes/sicily/garden.ts       cypress, pine, palm, lemon tree, vine
src/scene/themes/sicily/things.ts       pots, laundry, umbrellas, scooters, boats
src/scene/themes/sicily/props.ts        many copies of one thing in the sun
src/scene/themes/sicily/dressing.ts     where they stand
src/scene/themes/sicily/bloom.ts        the plant on the open house, petals on the path
```

## Constitution check

| Principle | How | Result |
|---|---|---|
| I. The city never lies | same layout; scenery named in the legend | pass |
| II. One authored place | amended to 1.4.0: one place, three looks; in the southern one the place is colourful and the accent is the one hue nothing else may have | pass after amendment |
| III. Same snapshot, same city | every choice comes from the seed of the layout or of the parcel | pass |
| IV. Without mouse, motion or WebGL | buttons; a cut under reduced motion; no button without a scene to change | pass |
| V. Spend frames like money | shadows and clouds drawn when the hour changes; nothing built before the press | pass |

Rejected: photographs or scanned textures (downloads, licences, another world than the rest), a day for the northern
harbour (its amber means light in the dark), shadow maps in every frame (the city stands still).
