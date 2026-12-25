# Contract: city theme

A theme decides how the city looks. It cannot decide where anything stands, what is selected, how the camera moves or
what the interface says. The product must work with any theme that satisfies this interface.

The interface is `src/scene/themes/types.ts`; the code is the contract. In short:

| Member | Meaning |
|---|---|
| `id`, `accent` | its name, and the one colour that marks habitation, the last commit and the chosen path |
| `build({ layout, marks, quality, mood })` | builds the whole city once, as a generator: it yields every few milliseconds so that the page can go on |
| `root`, `exposure`, `wind` | what to draw, how bright, and how strong the shared swell is |
| `setSelection`, `setThread`, `setPeople` | state owned by the stage and the simulation |
| `setEmphasis(emphasis)` | an answer: buildings to light, buildings that stay, arcs between them; the rest steps back. `null` gives the city back |
| `setMood(mood, cut)` | an hour of this look, see `HOURS` in `src/app/state.ts`; one of another look is answered with the first of its own |
| `setBoat`, `setCourse` | the boat and its course; `null` when nobody sails |
| `update(frame)` | time, eye, pixel scale; no allocation |
| `prepare(info)` | the theme's own passes before the frame, for example a mirror; a generator, so that the first time each pass gets a frame of its own |
| `setFront(front)` | the edge of a change, while this look comes or goes |
| `setQuality`, `dispose` | give up detail in steps; release everything it created |

Rules

1. Building volumes stay inside `parcel.width × parcel.depth × parcel.height`; the camera relies on it.
2. A door is at `parcel.door`, facing `parcel.facing`; the seam is on the axis of that façade.
3. The accent marks habitation, the last commit, the chosen path and the answer to a question only: `#FFB15B` in
   `harbour`, `#FF2A2A` in `blocks`, `#E0116F` in `sicily`. The interface repeats it in `src/ui/styles.css` under
   `[data-look]`.
4. No network access, DOM, timers, `Math.random` or `Date.now`.
5. At most 220 draw calls for a frame, mirror and wave transforms included, and no per-building or per-window objects.
6. `dispose()` returns `renderer.info.memory` to its value before `build()`.
7. The drawn sea has the height that `src/simulation/sea.ts` gives for the theme's `wind`; the boat floats on it.
8. Materials write linear light. `src/scene/picture.ts` alone sets tone and writes to the screen.
9. Columns and arcs come from `src/scene/themes/signals.ts`, so that they mean the same in every look. By day they cover
   what lies behind them, because light added to a bright wall cannot be seen. A theme decides how the rest of its city
   steps back while there is an answer.
10. Two themes may be drawn at once while one replaces the other (`src/scene/look.ts`). A theme must bear being created
   in the middle of a voyage, and being told its whole state again. It keeps nothing outside its `root`.
11. A change is made out of two whole pictures by `src/scene/passage.ts`, which finds the edge from their depth. Materials
    know nothing about it. A look whose things move at the edge, as the cubes of `blocks` do, hears of it in `setFront`.
12. `harbour` is the base and travels with the scene. A look of some size travels apart: `src/scene/themes/index.ts`
    fetches it after the first picture or when it is asked for, and nothing changes until it is here.
13. Landmarks, beaches, squares and things over canals stand for no file. They take their places from the layout, so that
    they stand in the same spot in every look.
14. Things with many copies are drawn through `src/scene/themes/flock.ts`, large single things through `pieces.ts`.
