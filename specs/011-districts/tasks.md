# Tasks: Districts

A box is ticked only after its check has run.

- [x] T1101 [FR-1101–1103, FR-1106] Quarters, characters, canals, beaches, squares · **Checked**: `districts.test.ts`; plans of the demo, Vite, three.js, Excalidraw and Node drawn and looked at. Vite has 47 islands in 24 districts
- [x] T1102 [FR-1104] Landmarks in three looks · **Checked**: `districts.test.ts` for their room and height; frames from the boat and from above
- [x] T1103 [FR-1105] Piers, names and answers for quarters · **Checked**: `districts.test.ts`, browser journeys to a building and back
- [x] T1104 [FR-1107, SC-1101] Change of look in small steps · **Checked**: table below; browser tests of hurried presses, of reduced motion and of what stays in memory
- [x] T1105 [FR-1108, SC-1102, SC-1103] Culling and simple shapes · **Checked**: Vite aboard: Sicily 219 draw calls and 2.1 million triangles (8.9 before), harbour 175 and 1.5 (3.2 before), blocks 127 and 1.3 (1.6 before)
- [x] T1106 [FR-1109] First guess and steps of quality · **Checked**: `quality.test.ts` with simulated graphics cards
- [x] T1107 [FR-1110] Water of the harbour and of Sicily · **Checked**: frames at five heights before and after
- [x] T1108 The far shore of the harbour stands on land, and the sea reaches it from every height · **Checked**: the same frames before and after
- [x] T1109 No draw reads past the end of a buffer · **Checked**: the browser tests fail on any error of the graphics card. They found one, in a look without flags

## Change of look, before and after

Vite, 1728×1000 at 2×, aboard, shaders new to the machine, a game running beside the browser. "Lost" is the time by which frames
came later than 60 a second would ask.

| Change | Longest stop before | after | Lost before | after |
|---|---|---|---|---|
| harbour to Sicily | 3.23 s | 0.33 s | 10.7 s | 4.0 s |
| Sicily to Blocks | 1.88 s | 0.37 s | 4.8 s | 1.0 s |
| Blocks to harbour | 1.02 s | 0.22 s | 4.0 s | 1.0 s |

## Known limits

- The stops that remain are single shaders that the driver finishes when they are first drawn. A page cannot divide them.
- Time on the graphics card, measured in turns with the build before: Sicily aboard fell by half (45 to 21 ms, on a card that a game kept busy). From above, the three looks cost about as much as before (within 20 %), because nearly all of that time is water. Weak machines are helped there by drawing fewer pixels.
- A weak laptop and a phone were not at hand. The lowest rung costs about a quarter of the best one on the reference laptop.
