# Plan: Districts

## Plan of the city

`src/layout/quarters.ts` cuts a district where one folder ends and the next begins, as evenly as that allows, and gives each quarter a
character and a colour family. `island.ts` lays out streets, gardens, squares and beaches by character, `archipelago.ts` places
quarters of one district close together, `bridges.ts` holds the shape of a bridge for drawing and for the boat alike.
`signposts.ts` answers which quarter carries the name of a folder and which pier serves a building.

Landmarks are drawn once as a shape (`themes/landmarks.ts`). Harbour and Sicily give it their stone, Blocks turns it into cubes (`blocks/voxels.ts`).

## Change of look

A graphics card finishes a shader only when it is drawn for the first time, with the page waiting. So `look.ts` builds a look as a
generator: a few milliseconds of work for each frame, then every shader is compiled in parallel, then each is drawn once on a small
hidden target, one in a frame. During the change both looks are drawn, each into a picture of its own, and `passage.ts` lays the two
together by their depth. The shaders of a look know nothing about it, so nothing is compiled when a change begins or ends. The next
look is prepared as soon as the pointer rests on its button.

## Drawing less

| Part | Does |
|---|---|
| `themes/flock.ts` | copies of one thing in cells of a grid; draws only cells in view, in up to three shapes by distance; mirror and varnish choose for themselves |
| `themes/coarse.ts` | makes the simple shapes out of the fine ones: thin and small pieces go, tubes become flat |
| `themes/pieces.ts` | cuts the ground of a city into parts with bounds of their own |
| `blocks/cubes.ts` | a cube is the three faces turned to the eye |
| `sicily/caustics.ts` | two nets of light take turns, one in a frame |
| `sicily/sea.ts` | the seabed is not worked out where the surface hides it |

## Water

A tile of waves repeats. From above, one set in two sizes takes turns, long waves bend and come in groups, and gusts, lanes along
the wind and currents lie over it, from metres to kilometres. What is finer than a few pixels stays in the light as roughness.

## Quality

`powerOf` reads the kind of graphics card and gives the first rung. `QualityGovernor` leaves out the slowest tenth of the frames, which
are stalls and not a trend, goes down by as many rungs as the time asks for, and climbs quickly until the first slow spell. There are
two more rungs below the old lowest one.
