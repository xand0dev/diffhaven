# Tasks: Sail the Harbour

A box is ticked only after its check has run.

## Phase 1. Ground

- [x] T201 Amend the constitution to 1.1.0
- [x] T202 Rename the base theme to `harbour`; moods as shared uniforms
- [x] T203 `picture.ts`: linear light, glow, exposure

## Phase 2. Water and boat (US1)

- [x] T204 [P] `sea.ts` with unit tests for bounds, slope and shader table
- [x] T205 [P] `boat.ts` with unit tests for way, turning, walls and rest
- [x] T206 Ripples, mirror, water surface; frames reviewed at three heights
- [x] T207 Wake and foam; walls send waves back
- [x] T208 Launch model, lights, helmsman, chase camera

## Phase 3. Course (US2)

- [x] T209 [P] `waterway.ts` with unit tests on the demo and on 24 islands
- [x] T210 Autopilot, lanterns on the water, mooring
- [x] T211 Address, controller, interface, touch pad, keyboard

## Phase 4. Mood (US3)

- [x] T212 Moon, stars, northern light, beam, mist
- [x] T213 Night, dawn and rain; transition; control
- [x] T214 Sound

## Phase 5. Proof

- [x] T215 Browser tests: take the boat, sail to a file, reload, Back, reduced motion, no WebGL2
- [x] T216 Frame times on the reference laptop; tiers of the governor
- [x] T217 Frames at 1440×900, 390×844 and 720×1280 reviewed; posters and README pictures replaced
- [x] T218 Legend, README, STATUS, ROADMAP

## Evidence

Merged in [pull request 2](https://github.com/xand0dev/diffhaven/pull/2): 169 unit tests and 29 browser tests in CI,
frames of three moods at 1440×900 and 390×844, frame times on one laptop (Apple M5 Pro). No physical phone was tested.
