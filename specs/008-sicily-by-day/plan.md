# Implementation Plan: Sicily by Day

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Decisions

**Sunlight first.** What makes a place southern is hard sun and cool shade. The city does not move, so its shadows are
drawn into depth maps when the sun has moved: one picture of the whole city and a finer one of 54 m around the eye,
taken again every five metres and only with what can throw a shadow into it. While the hour changes both are out of date
all the time; then they and the reflection in the varnish of the boat take turns, one in a frame, so that no frame costs
more than the others. The boat has a picture of its own in every frame, people are drawn into the light as flat
silhouettes. Sky light is not a constant either: a small texture holds how much sky each place of the plan sees at
several heights, so alleys and courtyards are darker than squares.

**Water with a bottom.** The surface is the one of 004: the same spectrum, mesh, wake and mirror. New is what lies under
it. The transform behind the waves now puts four pieces together at a time instead of two, which gives the same numbers
in half the passes, in the harbour too. A texture with the distance to the nearest quay gives the depth. A refracted ray
finds the bottom or the foot of a wall, light is absorbed on the way there and back, and the caustics come from the same
waves: a grid of rays is bent by the slopes and lands on a tile, where crowded rays are bright.

**Houses out of moulds and a wall shader**, as in the harbour. Shutters, frames, cracks and the shade in a window recess
are computed; roofs, cornices, arches, balconies and stairs are geometry, because the outline is what the eye reads.

**Plants out of cards.** Twigs are drawn once into a picture at the start; a crown is a hundred cards lit as one round
thing. Fruit is two triangles that turn to the eye and are shaded as a ball. A lemon tree has 398 triangles.

**Only what is near is asked.** Before a pot is put down, houses, streets, doors and bridges have to be clear of it. A
plan with 3,000 files has too many of them to go through for every pot, so each is entered into cells of 8 m
(`layout/nearby.ts`) and a place asks its own cell.

**Magenta is the accent.** The seam of a façade becomes a bougainvillea that climbs around the door and over the name,
the path a carpet of petals, the course a row of paper lanterns, and a flag flies on the roofs that the last commit
touched. By day added light cannot be seen against a white wall, so columns and arcs cover what is behind them.

**Hours belong to a look.** `Mood` grows by `noon`, `sunset` and `shower`. A table in the application state says which
hours a look has. A theme that is asked for an hour of another look answers with its first one.

**The look travels apart.** Its code is 65 kB compressed. It is fetched after the first picture has been shown, or at
once when it is asked for, and nothing changes until it is here. `Stage.bringLook` hides this from the interface. A page
that opens in this look has a still of it for the first second, `public/poster-sicily.webp`.

**Reuse without a second harbour.** What has no look of its own is imported from `harbour/`: spectrum, wake, mirror,
hull, moulds, names, plan. What has one, but differs only in colours, gets them as a parameter with the harbour's value
as the default. The states of a façade (`seams.ts`) and the course of the weather (`weather.ts`) moved one level up,
because three looks need them. Everything else is new and lives in `sicily/`.

**Sound by region.** `harbour.ts` is the switch. It fetches the rest at the first press: `voice.ts` with water, motor,
rain and wind, and a band for each part of the world. The southern one has cicadas, gulls, bells of a village and a
mandolin made of a delay line, with a tune written for this place.

## Structure

```text
src/scene/themes/index.ts               which looks are here, and which are fetched
src/scene/themes/{seams,weather}.ts     what every look needs
src/scene/themes/sicily/
  index.ts                              the look, put together
  palette.ts hours.ts daylight.ts       colours; noon, golden hour, sun shower; sun, shade and air for every shader
  shadows.ts openness.ts silhouettes.ts depth maps, how much sky a place sees, shadows of people
  sky.ts clouds.ts coast.ts bay.ts      dome and rainbow, clouds, volcano and villages, yachts and stacks in the sea
  shoals.ts caustics.ts sea.ts          depth, light on the bottom, the water
  architecture.ts homes.ts              outlines of the five kinds; which windows have a balcony
  facade.ts buildings.ts                walls, windows, shutters, doors, name plates
  ground.ts yard.ts                     limestone, quays, gardens; which places are free
  leaves.ts plants.ts greenery.ts       twigs, what grows, its material
  gardens.ts                            where it grows
  shapes.ts wares.ts dressing.ts        small things, their material, where they stand
  summer.ts                             the boat, the people and the lanterns in July
  bloom.ts infiorata.ts flags.ts        the chosen house, the path of petals, the last commit
src/sound/{harbour,voice,desk,band}.ts  switch, water and weather, tools, what a band is
src/sound/{north,south,siciliana}.ts    two bands and the tune of the second
```

## Constitution check

| Principle | How | Result |
|---|---|---|
| I. The city never lies | same layout; scenery named in the legend | pass |
| II. One authored place | amended to 1.4.0: one place, three looks; in the southern one the place is colourful and the accent is the one hue nothing else may have | pass after amendment |
| III. Same snapshot, same city | every choice comes from the seed of the layout or of the parcel | pass |
| IV. Without mouse, motion or WebGL | buttons; a cut under reduced motion; no button without a scene to change | pass |
| V. Spend frames like money | shadows and clouds drawn when the hour changes; nothing built before the press; the code comes after the first picture | pass |

Rejected: photographs or scanned textures (downloads, licences, another world than the rest), a day for the northern
harbour (its amber means light in the dark), shadow maps in every frame (the city stands still).
