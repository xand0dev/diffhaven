# Plan: Any Frame

## Camera

`src/scene/operator.ts` holds the camera behind the boat and knows only the plan (`Clearance`). It remembers where the boat has been.
Near bridges and in narrow water the eye keeps to that trail, because the hull fitted through there; elsewhere it swings free, a
quarter to one side. Before an arch it goes down through the middle of the span. Over land it climbs. When it cannot go far enough
off, the lens gets wider, so that the hull still fits. All weights are smooth, since a hard threshold is a jump.

## Quality

Measured on the reference laptop: 3 ms of a frame in Sicily do not depend on its size, and about 2 ms are added by every million pixels.
So pixels are the first thing to give up.

- `drawnRatio` gives the best picture for a window: at most 5.4 million pixels, twice the page at most, 1.5 times at least.
- `QualityGovernor` walks a list of rungs from scale 1 down to 0.46. It goes down after 40 slow frames, two or three rungs at once
  when frames are very slow. It tries a better rung after five smooth spells and doubles that patience with every failed try.
- If the lowest rung is no faster than the best one, the browser limits the rate by itself: the best picture comes back and that rate counts as normal.
- **Cause of the freezes**: rungs had 4, 2 and 0 samples at edges. The number of samples is a part of the compiled pipeline, so each
  change had all shaders built again. Now it is the same on every rung of a graphics card.
- `picture.ts` enlarges with a Catmull–Rom filter held between the neighbouring values and sharpens after AMD FidelityFX Super Resolution 1. Single
  bright pixels are not sharpened: they are glitter.

## Dots and blocks

| Seen | Cause | Repair |
|---|---|---|
| Steps along the joints of stone | `dFdx` of a height is shared by blocks of 2×2 pixels | heights are worked out in three places |
| Chequered stone in the harbour | one noise on a grid along the wall | three grids at odd angles |
| Grain on water | white noise shifts each reflected ray | a faint regular pattern; waves are read a level coarser, the rest stays as roughness |
| Dotted planks and chrome | grain and mirrored lamps finer than a pixel | faded by the size of a pixel; reflections blurred by how fast the surface turns |
| Orange dots on palms | rounding at the edge of a leaf read as a petal | only plants that bloom have petals |

## Pictures

An S-curve per hour (`Exposure.contrast`), waves of the wake limited in height with foam where they break, light from the water in vaults
and on quay walls, and in Blocks a disc of squares behind the city, lit panes and pools under lamps. All of it is scenery, and the legend says so.
