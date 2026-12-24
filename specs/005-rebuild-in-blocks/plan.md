# Implementation Plan: Rebuild in Blocks

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Decisions

**A look is a theme.** `blocks` satisfies the same contract as `harbour`. The stage talks to one `Look`, which holds the
theme that is on, repeats to a new theme everything the old one has been told, and draws both while one replaces the
other. The stage, the camera and the controller know only that a change is under way.

**The edge knows no material.** During a change every material gets a second copy. Its shader recovers the place of a
pixel from the picture itself, finds the cube of space it lies in, and leaves it out on the wrong side of the edge.
Cubes near the edge burn in the accent of the coming look. No theme had to be changed for this, and the copies are
thrown away at the end, so both looks cost nothing extra before and after.

**The pace.** The radius grows exponentially: slowly around the boat, across the streets in two seconds, over the horizon
in under seven. The sky has no distance, so it turns overhead first and meets the edge at the horizon.

**Cubes fly themselves.** A cube of the new city knows its place, so it drops into it one row after another instead of
being cut open by the edge.

**No frozen picture.** Shaders of both looks are made in the background and the change starts when they are ready.
Three.js asks for shader errors before first use, and the answer waits for the whole queue of the graphics process: 0.8 s.
The published site does not ask. The development server does.

**Same sea.** The columns stand at the height that the shared swell gives, so the boat floats and pitches as before. The
wake is the one of 004, read at the middle of each column.

**Outlines carry the kinds.** Broken top, steps, comb, plain block, row of small stacks. Large cities get larger cubes
instead of more: at most 42,000 for buildings.

## Structure

```text
src/scene/look.ts                  the look that can become another look
src/scene/front.ts                 the edge and the copies of materials
src/scene/themes/blocks/light.ts   colours, three weathers, light
src/scene/themes/blocks/cubes.ts   brushed steel cubes, seams and doors
src/scene/themes/blocks/plan.ts    where every cube stands
src/scene/themes/blocks/parcels.ts what the shader knows about a building
src/scene/themes/blocks/sea.ts     columns of water
src/scene/themes/blocks/boat.ts    the boat in cubes
src/scene/themes/blocks/agents.ts  people, courier, path and course
src/scene/themes/blocks/air.ts     the void, falling digits, names
src/scene/themes/blocks/splash.ts  cubes thrown up by the boat
```

## Constitution check

| Principle | How | Result |
|---|---|---|
| I. The city never lies | same layout; digits named as scenery; legend for each look | pass |
| II. One authored place | amended to 1.2.0: one place, two looks, one accent in each | pass after amendment |
| III. Same snapshot, same city | cubes are a function of the layout; unit test | pass |
| IV. Without mouse, motion or WebGL | a button; a cut under reduced motion; no button without a scene to change | pass |
| V. Spend frames like money | nothing built before the press, everything released after; both checked by counts | pass |

Rejected: a cross-fade (two ghosts of a city, no event), a reload with another theme (loses the ride), morphing the
geometry of one look into the other (ties the themes to each other), cutting the edge inside every theme's shaders
(every future theme would pay for it).
