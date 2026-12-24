# Contract: city theme

A theme decides how the city looks. It cannot decide where anything stands, what is selected, how the camera moves or
what the interface says. The product must work with any theme that satisfies this interface.

The interface is `src/scene/themes/types.ts`; the code is the contract. In short:

| Member | Meaning |
|---|---|
| `create({ layout, marks, quality, mood })` | builds the whole city once |
| `root`, `exposure`, `wind` | what to draw, how bright, and how strong the shared swell is |
| `setSelection`, `setThread`, `setPeople` | state owned by the stage and the simulation |
| `setMood(mood, cut)` | `night`, `dawn` or `rain`; every theme answers all three |
| `setBoat`, `setCourse` | the boat and its course; `null` when nobody sails |
| `update(frame)` | time, eye, pixel scale; no allocation |
| `prepare(info)` | the theme's own passes before the frame, for example a mirror |
| `setQuality`, `dispose` | give up detail in steps; release everything it created |

Rules

1. Building volumes stay inside `parcel.width × parcel.depth × parcel.height`; the camera relies on it.
2. A door is at `parcel.door`, facing `parcel.facing`; the seam is on the axis of that façade.
3. `#FFB15B` marks habitation and the chosen path only.
4. No network access, DOM, timers, `Math.random` or `Date.now`.
5. At most 220 draw calls for a frame, mirror and wave transforms included, and no per-building or per-window objects.
6. `dispose()` returns `renderer.info.memory` to its value before `create()`.
7. The drawn sea has the height that `src/simulation/sea.ts` gives for the theme's `wind`; the boat floats on it.
8. Materials write linear light. `src/scene/picture.ts` alone sets tone and writes to the screen.
