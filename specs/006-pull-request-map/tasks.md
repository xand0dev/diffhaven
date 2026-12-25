# Tasks: Pull Request Map

A box is ticked only after its check has run.

- [x] T601 [US1] Pull requests, changed files, patches and raw files in the source · **Checked**: contract tests with a fake transport: three requests, a pinned older head, a push between two answers, a renamed file, a missing pull request
- [x] T602 [US1] Facts of a file, aliases, graph · **Checked**: unit tests on imports, re-exports under another name, CommonJS, `extends` of settings, workspaces
- [x] T603 [US1] Findings in three levels · **Checked**: unit tests for each level; seven merged pull requests of large projects, listed below
- [x] T604 [US1] Reading a whole project in a worker, with a cache · **Checked**: unit tests: each file once, nothing the second time, failures counted; browser test with the raw host cut off
- [x] T605 [US1] Columns, arcs, pins and a quiet city in both looks · **Checked**: frames of the demo, `vitejs/vite` and `excalidraw/excalidraw`, three weathers, 1440 and 390 px wide
- [x] T606 [US2] Route, changed lines beside the source, next stop on foot and by boat, Markdown · **Checked**: browser tests from the first stop to the last, by boat, and of the clipboard
- [x] T607 [US3] Who uses a file · **Checked**: browser test with its own address, reload and the way back
- [x] T608 [US4] Where to start · **Checked**: unit test of the walk and its reasons, browser test
- [x] T609 [US1] A file of a pull request gets its own building · **Checked**: unit test at 3,000 files on the phone budget
- [x] T610 The bundled pull request · **Checked**: unit test: what it forgets and in which order it is read
- [x] T611 Text mode, keyboard, phone, policy · **Checked**: browser tests; Back and the legend stay in reach above the sheet of a phone
- [x] T612 Frame times, with other programs on the same GPU · **Checked** at 1440×900, 2×: demo 12.6 ms median without the map and 12.6 ms with it; in blocks 7.7 ms
- [x] T613 Published and checked at the live address · **Checked** on 2026-12-25: the demo answers without a GitHub request; `vitejs/vite#24537`, `excalidraw/excalidraw#13014` and `sindresorhus/ky#873` take three each and are answered after 19, 10 and 3 s, while another program used the same GPU

## Trial on merged pull requests

All of these had passed their own checks, so a map that calls something broken here would be wrong. Read on 2026-12-25.

| Pull request | Source files read | Imports of changed files from outside | Named by the map | Called broken |
|---|---|---|---|---|
| `vitejs/vite#24537` | 1,733 | 56 | 2 | 0 |
| `excalidraw/excalidraw#13014` | 843 | 163 | 15 | 0 |
| `excalidraw/excalidraw#13013` | 839 | 3 | 0 | 0 |
| `vuejs/core#16798` | 798 | 134 | 4 | 0 |
| `honojs/hono#5746` | 427 | 27 | 0 | 0 |
| `sindresorhus/ky#873` | 52 | 16 | 9 | 0 |
| `TanStack/query#12843` | 2,299 | 29 | 29, mostly examples and test fixtures | 0 |

Each took three API requests. In the browser the first answer for `vitejs/vite` came after 7 s and for
`excalidraw/excalidraw` after 4 to 11 s. What this trial cannot show is how often the map finds a real mistake. The
bundled pull request shows only that it can.
