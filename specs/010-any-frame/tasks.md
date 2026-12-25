# Tasks: Any Frame

A box is ticked only after its check has run.

- [x] T1001 [FR-1001–1004] The camera aboard · **Checked**: `operator.test.ts`, 20 checks on rides through the demo and a plan of 900 files, on a wide and an upright screen
- [x] T1002 [FR-1002] The shelter on a pier no longer hides the boat · **Checked**: found on a frame of a phone, a test that failed without the repair, and the same frame again
- [x] T1003 [FR-1005] Photo by `P` and by a button · **Checked**: browser test of the download; files of 3,840×2,400 px from a desktop window
- [x] T1004 [FR-1006] Light of all hours, wake, vaults, disc and lamps in Blocks · **Checked**: frames at even intervals during rides in all looks, on a desktop and a phone
- [x] T1005 [FR-1007, FR-1010] Steps of quality · **Checked**: `quality.test.ts` with simulated graphics cards and a browser held at 30 frames a second
- [x] T1006 [FR-1008, SC-1002] No freeze at a change of quality · **Checked**: before, frames of 1.0 to 2.4 s in large windows; now the longest is 33 ms on the way down and 17 ms on the way back
- [x] T1007 [FR-1009, FR-1011] Sharpness, stone, water, planks, chrome, leaves · **Checked**: enlarged cuts of the same view before and after, at 1× and 2×
- [x] T1008 [SC-1003] Frame times at 1728×1000, 2×, with a game running beside the browser: harbour 5.4 to 8.6 ms, Sicily 8.2 to 15.0 ms at the median. At 1920×970, 1×: Sicily 5.9 to 11.5 ms · **Checked**: `lab` script without a frame limit
- [x] T1009 The tests of the project · **Checked**: 259 unit tests and 53 browser tests on a graphics card, 6 smoke tests without one

## Known limits

- When the boat turns on the spot below a bridge, an upright screen cuts off the tip of the hull for a moment (about 4 % of the frames in the demo, 0.6 % on a wide screen).
- Blocks was not measured again after the change of the quality steps; it was at 3 to 5 ms before.
