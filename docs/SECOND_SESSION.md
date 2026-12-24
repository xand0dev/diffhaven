# Task for a second engineer: theme `first-light`

Not started. The owner decides whether it starts at all; nothing in the product depends on it.

## Goal

A second look for the same city, chosen with `?theme=first-light`: a paper model on a drafting table under one low
lamp. White card buildings, pencil lines, blue ink for water, folded-paper boat. It must be calm where `harbour` is
rich, and prove that a theme can be replaced without touching the product.

## Place

| | |
|---|---|
| Base commit | `a2e874706b9073828d234b9f638d2738e1a86bbe` (`main`) |
| Branch | `theme/first-light` |
| Worktree | `../DIFFHAVEN-theme`, next to the main checkout |

```bash
git fetch origin
git worktree add ../DIFFHAVEN-theme -b theme/first-light a2e874706b9073828d234b9f638d2738e1a86bbe
cd ../DIFFHAVEN-theme && npm ci
npm run dev -- --port 5174
```

Test scene: `http://localhost:5174/diffhaven/?theme=first-light&probe#/demo/v1`, and the same with `?sail=1` at the
end for the boat. With `probe`,
`diffhaven.probe()` in the console returns draw calls, geometries and the camera. The demo needs no GitHub request.

## Your files

- `src/scene/themes/first-light/**`: everything new.
- `src/scene/themes/index.ts`: one import and one entry in `THEMES`. The default stays `harbour`.

Read [the theme contract](../specs/001-follow-import-city/contracts/theme.md) first, then
`src/scene/themes/types.ts`, then `src/scene/themes/harbour/index.ts` as a worked example.

## Contracts you do not change

`src/scene/themes/types.ts`, `src/scene/port.ts`, `src/scene/picture.ts`, `src/scene/stage.ts`, `src/domain/**`,
`src/layout/**`, `src/simulation/**`, `src/app/**`, `src/ui/**`, `src/scene/themes/harbour/**`, dependencies and the
lockfile, routes, workflows, Pages, global styles, `main`. Only the coordinator changes these. If one is in your way,
write down what you need and why, and go on with something else.

You may import from `harbour/` only what has no look of its own (`mold.ts`, `props.ts`). Copy anything else.

## Acceptance

1. `npm run check`, `npm run build` and `npm run e2e` pass; the default theme gives the same frames as before.
2. With `?theme=first-light` the journeys work: open `dispatch.ts`, follow the import on line 4, Back twice, take the
   boat, sail to a file, moor, read.
3. `night`, `dawn` and `rain` differ. `#FFB15B` marks only habitation and the chosen way.
4. The boat floats on the drawn water in every mood. No door, name or berth is covered.
5. At most 220 draw calls and a median frame under 16.7 ms at 1440×900. Returning to
   the demo from another city, again and again, does not raise `diffhaven.probe().geometries`.
6. The initial JavaScript does not grow: the theme lives in the scene chunk.
7. Frames of the landing, a street, the helm and a journey at 1440×900 and 390×844 are attached to the pull request.

## Hand-over

1. Commit in small steps on your branch. No force push, no push to `main`.
2. Merge the current `main` into your branch and run the acceptance again.
3. Open a pull request with the frames, the measured numbers and open questions.
4. The coordinator reviews and merges. The owner then chooses: keep `harbour`, change the default, or offer both.
