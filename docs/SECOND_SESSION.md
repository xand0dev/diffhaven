# Task for a second engineer: theme `first-light`

Not started. The owner decides whether it starts at all; nothing in the product depends on it.

## Goal

A fourth look for the same city, reached with `?theme=first-light` until the owner accepts it: a paper model on a drafting table under one low
lamp. White card buildings, pencil lines, blue ink for water, folded-paper boat. It must be calm where `harbour` is
rich, `blocks` is hard and `sicily` is loud.

## Place

| | |
|---|---|
| Base commit | the head of `main` when you start; write it down in the pull request |
| Branch | `theme/first-light` |
| Worktree | `../DIFFHAVEN-theme`, next to the main checkout |

```bash
git fetch origin
git worktree add ../DIFFHAVEN-theme -b theme/first-light origin/main
cd ../DIFFHAVEN-theme && npm ci
npm run dev -- --port 5174
```

Test scene: `http://localhost:5174/diffhaven/?theme=first-light&probe#/demo/v1`, and the same with `?sail=1` at the
end for the boat. With `probe`,
`diffhaven.probe()` in the console returns draw calls, geometries and the camera. The demo needs no GitHub request.

## Your files

- `src/scene/themes/first-light/**`: everything new.
- `src/scene/themes/index.ts`: one entry in `APART`, so that the look is fetched after the first picture. The default stays `harbour`.

Read [the theme contract](../specs/001-follow-import-city/contracts/theme.md) first, then
`src/scene/themes/types.ts`, then `src/scene/themes/blocks/index.ts` as a worked example; `sicily/index.ts` is the larger one. The buttons at
the top right offer the looks that are not on; one more of them, the words of the legend, the hours of the look in
`src/app/state.ts`, its still in `public/` and `?theme=first-light` in `src/main.tsx` are the coordinator's part. Until then
change the `look` in your own copy of `src/main.tsx` and leave that change out of the commits.

## Contracts you do not change

`src/scene/themes/types.ts`, `src/scene/port.ts`, `src/scene/picture.ts`, `src/scene/stage.ts`, `src/scene/look.ts`,
`src/scene/passage.ts`, `src/scene/themes/signals.ts`, `src/domain/**`,
`src/layout/**`, `src/simulation/**`, `src/app/**`, `src/ui/**`, `src/scene/themes/harbour/**`,
`src/scene/themes/blocks/**`, `src/scene/themes/sicily/**`, `src/scene/themes/{seams,weather}.ts`, dependencies and the
lockfile, routes, workflows, Pages, global styles, `main`. Only the coordinator changes these. If one is in your way,
write down what you need and why, and go on with something else.

You may import from `harbour/` only what has no look of its own (`layer.ts`, `mirror.ts`, `mold.ts`, `names.ts`, `plan-texture.ts`, `props.ts`, `wake.ts`). Copy anything else.

## Acceptance

1. `npm run check`, `npm run build` and `npm run e2e` pass; the default theme gives the same frames as before.
2. With `?theme=first-light` the journeys work: open `dispatch.ts`, follow the import on line 4, Back twice, take the
   boat, sail to a file, moor, read.
3. `night`, `dawn` and `rain` differ. The accent of the theme marks only habitation, the chosen way and answers.
   With `#/demo/v1?pull=1` the columns and arcs are readable and the rest of the city steps back.
   A change to and from `harbour` at the helm leaves no part of either city behind.
4. The boat floats on the drawn water in every mood. No door, name or berth is covered.
5. At most 220 draw calls in any frame and a median frame under 16.7 ms at 1440×900. Returning to
   the demo from another city, again and again, does not raise `diffhaven.probe().geometries`.
6. The initial JavaScript does not grow: the theme lives in a chunk of its own.
7. Frames of the landing, a street, the helm and a journey at 1440×900 and 390×844 are attached to the pull request.

## Hand-over

1. Commit in small steps on your branch. No force push, no push to `main`.
2. Merge the current `main` into your branch and run the acceptance again.
3. Open a pull request with the frames, the measured numbers and open questions.
4. The coordinator reviews and merges. The owner then chooses: keep it out, offer it beside the others, or make it the default.
