# Implementation Plan: Sail the Harbour

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Constitution check

| Principle | Effect |
|---|---|
| I. The City Never Lies | Boat, course lights, weather and northern light are scenery and are named so in the legend. The course leads only to a file that exists in the snapshot. |
| II. One Authored Place | Amended in 1.1.0: one harbour in three moods. Amber keeps its meaning; sky and moon stay cool. |
| III. Same Snapshot, Same City | Course, sea and boat are pure functions. The layout does not depend on them. |
| IV. Mouse, Motion, WebGL | Helm works by keys and touch. Reduced motion gets a cut to the pier. Text mode is untouched. |
| V. Frames and Requests | Amended in 1.1.0: a second scene pass for the mirror and a light pass are allowed on upper tiers. The governor gives them up first. |

## Structure

```text
src/simulation/sea.ts        wave table, height and slope, and the same table for the shader
src/simulation/boat.ts       thrust, drag, drift, buoyancy, walls
src/simulation/helmsman.ts   follows a course; the autopilot
src/layout/waterway.ts       walls of the harbour, berths, course over water
src/scene/picture.ts         HDR target, glow, exposure, grain; the only place that writes to the screen
src/scene/voyage.ts          boat, helm, course and mooring for the stage
src/scene/themes/harbour/    (renamed from dawn) moods, spectrum, water, mirror, wake, launch, course, aurora, beam, rain
src/sound/harbour.ts         Web Audio: water, motor, wind, chords, horn
src/ui/Helm.tsx              destination, speed, mooring, touch pad
src/ui/Atmosphere.tsx        mood and sound
```

## Decisions

**Water.** Four layers, each doing what it is good at. Since [004](../004-real-water/plan.md) wind waves come from a
spectrum and the wake from exact dispersion; the text below is the first version.

1. *Swell*: a handful of long waves moves the vertices and the boat. One table feeds TypeScript and GLSL.
2. *Ripples*: each frame a small target sums directional waves with true deep-water dispersion into slopes for two
   tile sizes. Mip levels keep far water calm; the slope that a level loses becomes roughness.
3. *Mirror*: the city is drawn again from below the surface at reduced size, clipped at the water line. The water
   reads it several times along the line of sight, so lights stretch into columns the way they do on film.
4. *Wake*: a wave equation on a window that travels with the boat. The hull displaces it, quays reflect it, and
   foam is kept in another channel.

Rejected: a tiling normal picture (repeats, scrolls instead of travelling), screen-space reflections (lose the
roofs above the frame), an FFT ocean (made for open sea, more passes than a sheltered harbour needs).

**Light.** Materials write linear light into a half-float target. One last pass adds glow from a chain of
half-size copies, sets exposure and writes the screen. Tone therefore lives in one function instead of in every
material.

**Boat.** Three circles stand for the hull against walls. Heights at bow, stern and sides drive damped springs
for heave, pitch and roll. No physics engine.

**Course.** A* on a 4 m grid of the water with a price for closeness to walls, pulled straight where the line of
sight is free. Bridges are open only in the middle span.

**Place in history.** `sail=1` joins the city address; `file` is then the destination. Choosing another
destination replaces the entry, so one Back leaves the boat.

## Quality tiers

The table is the state of 002. The current one is `LADDER` in `src/scene/quality.ts`.

| Tier | Mirror | Ripples | Wake | Glow | Samples |
|---|---|---|---|---|---|
| 0 | sky only | 128 | no | no | 0 |
| 1 | plan rays | 256 | 256 | yes | 0 |
| 2 | scene at 0.4 | 256 | 384 | yes | 2 |
| 3 | scene at 0.5 | 512 | 512 | yes | 4 |
