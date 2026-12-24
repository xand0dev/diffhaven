# Implementation Plan: Real Water

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Decisions

**Waves from a spectrum.** A JONSWAP spectrum describes how much energy wind puts into each wavelength. Three square
tiles of 47, 11.7 and 2.9 m hold separate bands of it, so their sides never line up. An inverse Fourier transform on
the GPU turns them into height, sideways motion and slopes every frame. The sideways motion makes crests sharp and
troughs wide. What a pixel cannot resolve becomes roughness, so distant water glitters softly and does not flicker.

**A wake that travels correctly.** Water waves of different length run at different speeds, and this is what forms the
V behind a boat. The wake lives in a square that follows the boat. It is moved forward in frequency space with the
exact relation ω² = gk, and the hull presses on it as a moving weight. The V, the bow wave and the calm track follow
from that. Foam is a second field, made where the water breaks, that drifts and fades.

**Reflection with a distance.** The mirror keeps its depth. The water reads how far the reflected thing is and bends
the picture more for far things, so a quay stays straight at its foot and a tower breaks into streaks.

**A hull from lines.** The boat is lofted from a few curves, as a boat is drawn. One set of functions gives the skin,
the deck, the pressure on the water and the mask that keeps water out of the cockpit. The same functions are
available to the shaders, so they cannot disagree.

**Varnish needs a world.** A small cube picture is taken around the boat, one side each frame. Wood gets a clear coat
over it, chrome a sharp reflection. Shade in corners is baked once from the geometry when the boat is built.

**Falling back.** The lowest tier has a coarse water mesh, 64-point waves, no wake, no cube, fewer small objects and
0.8 pixels for each screen pixel.

## Structure

```text
src/scene/themes/harbour/fourier.ts   transforms on the GPU
src/scene/themes/harbour/ocean.ts     wind waves in three bands
src/scene/themes/harbour/wake.ts      the wake and its foam
src/scene/themes/harbour/foam.ts      a tile of foam
src/scene/themes/harbour/water.ts     the surface: mesh, light, reflection
src/scene/themes/harbour/hull.ts      the lines of the boat, for code and shaders
src/scene/themes/harbour/joinery.ts   planks, tubes, pads and discs
src/scene/themes/harbour/shade.ts     baked shade
src/scene/themes/harbour/runabout.ts  the boat, part by part
src/scene/themes/harbour/varnish.ts   its materials
src/scene/themes/harbour/around.ts    the cube picture around it
src/scene/themes/harbour/launch.ts    how it floats, trims and carries its lamps
```

`ripples.ts` of 002 is gone; `ocean.ts` replaces it.

Rejected: a downloaded boat (licence, size, someone else's style), ray marching the surface (too slow at 2× pixels),
a height-field wake with one wave speed (gives rings, not a V), screen-space reflections (they lose everything
outside the frame, and the best reflections come from there).
