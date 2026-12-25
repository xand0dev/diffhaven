# Tasks: Rebuild in Blocks

A box is ticked only after its check has run.

- [x] T501 [US1] `Look` and `front.ts`: two themes at once, copies of materials, state told again · **Checked**: frames of the change every 0.7 s at the helm in both directions, on the first screen, over the whole city and on a phone
- [x] T502 [US1] `Stage.setLook`, `Controller.setLook`, the button · **Checked**: unit test: place, file and history stay; browser tests: sailing on, reading, hurried presses
- [x] T503 [US2] Buildings, islands, bridges, piers, lamps, lighthouse in cubes · **Checked**: unit tests: same city gives same cubes, inside the parcel, outlines differ, red only on marked roofs, budget at 3,000 files
- [x] T504 [US2] Sea of columns, wake, boat, splash · **Checked**: frames at the berth and under way in three weathers
- [x] T505 [US2] People, path, course, digits, names, open door · **Checked**: frames of a street, three doors and a course
- [x] T506 [US2] Colours of the interface, words of the legend · **Checked**: browser test of the legend, frames at 1440 and 390 px wide
- [x] T507 [US1] Sound of the change · **Checked**: no error with the sound on. Not judged by ear
- [x] T508 [US3] Long frames during a change · **Checked** at 1440×900, 2×: into blocks 33 and 117 ms in the demo, 67 ms in `vitejs/vite`; back 183 and 83 ms, and 283 ms; every other frame under 28 ms
- [x] T509 [US3] Frame times in blocks, with a game running on the same GPU · **Checked**: demo 5–8 ms median, `vitejs/vite` 6–8 ms, top tier, 71 draw calls; three requests
- [x] T510 [US3] Nothing is left behind · **Checked**: 60 geometries in the harbour before and after the visit to blocks, 20 in blocks
- [x] T511 Browser tests on a GPU and in CI mode · **Checked**: 34 of 34 in both
- [x] T512 Published and checked at the live address · **Checked**: 2026-12-25, commit `469bf53`
