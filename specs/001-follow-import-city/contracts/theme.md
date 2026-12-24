# Contract: city theme

A theme decides how the city looks. It cannot decide where anything stands, what is selected, how the camera moves or
what the interface says. The product must work with any theme that satisfies this interface.

```ts
interface CityTheme {
  readonly id: string;
  create(input: ThemeInput): ThemeInstance;
}

interface ThemeInput {
  layout: CityLayout;
  marks: ReadonlySet<number>;            // parcels in the last commit
  quality: Quality;
}

interface ThemeInstance {
  readonly root: Object3D;
  setQuality(q: Quality): void;
  setSelection(s: SelectionState): void; // selected parcel, hovered parcel, invited parcel, seam 0..1
  setThread(t: ThreadState | null): void;// route polyline and lit distance
  setPeople(p: PeopleBuffer): void;      // positions, headings, phases; owned by the simulation
  update(frame: FrameInfo): void;        // time, camera, viewport; no allocation
  dispose(): void;                       // releases everything it created
}
```

Rules

1. Building volumes stay inside `parcel.width × parcel.depth × parcel.height`; the camera relies on it.
2. A door is at `parcel.door`, facing `parcel.facing`; the seam is on the axis of that façade.
3. `#FFB15B` marks habitation and the chosen path only.
4. No network access, DOM, timers, `Math.random` or `Date.now`.
5. At most 40 draw calls for the whole theme, and no per-building or per-window objects.
6. `dispose()` returns `renderer.info.memory` to its value before `create()`.
