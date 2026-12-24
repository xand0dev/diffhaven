# Implementation Plan: Detail the Harbour

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Decisions

**Rooms without rooms.** The façade shader follows the ray from the eye through the glass into a box and finds the
wall, floor or ceiling it meets. A window costs a few instructions and no geometry. When a window becomes smaller
than about six pixels the shader stops looking inside and returns the average light of the room, so distant towers
do not flicker.

**Relief from height.** Masonry is a height function. Its screen derivatives tilt the normal, so brick joints and
stone edges answer the lamps without normal pictures. Relief fades with distance.

**Names.** One picture holds all names of the city, drawn with the fonts of the page. Each sign reads its part.

**Small things.** Every kind of object is one geometry and one instanced draw. The list of instances near the eye is
rebuilt as the visitor moves; matrices are computed once.

**Interface.** One spacing grid, one easing, hairlines instead of cards. Words name the thing itself.

## Structure

```text
src/scene/themes/harbour/facade.ts    windows, rooms and walls for the façade shader
src/scene/themes/harbour/names.ts     the picture with names
src/scene/themes/harbour/shapes.ts    geometry of every small object
src/scene/themes/harbour/props.ts     instanced drawing near the eye
src/scene/themes/harbour/dressing.ts  where the objects stand
src/scene/themes/harbour/strings.ts   bulbs between buildings and in trees
src/scene/themes/harbour/fjord.ts     mountains and lights on their shore
src/scene/themes/harbour/traffic.ts   ferries and gulls
src/ui/Chart.tsx                      the small chart at the helm
```

Rejected: downloaded model packs (size, licences, a look that is not ours), a baked texture atlas (weight, blur at
arm's length), bloom on every lamp (loses the difference between a lamp and a window).
