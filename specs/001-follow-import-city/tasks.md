# Tasks: Follow an Import Through a Living City

**Input**: Design documents from `/specs/001-follow-import-city/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: required by the specification (SC-006). Unit tests live in `tests/unit`, browser tests in `tests/e2e`.

**Format**: `[ID] [P?] [Story?] Description with path` · size S/M/L · **Done**: evidence needed to tick the box.
`[P]` marks work on separate files with no open dependency. Every task depends on the previous phase unless noted.

## Phase 1: Setup

- [x] T001 Pin the toolchain in `package.json`, `package-lock.json`, `.nvmrc`, `tsconfig.json`, `vite.config.ts` · S · **Done**: `npm ci` and an empty build pass
- [x] T002 Enforce module boundaries, no raw HTML and no clocks in pure code in `eslint.config.js` · S · **Done**: a deliberate violation fails lint
- [x] T003 [P] Add CI and Pages workflows in `.github/workflows/ci.yml`, `.github/workflows/verify.yml`, `.github/workflows/pages.yml` · S · **Done**: runs visible on GitHub

## Phase 2: Foundation

- [x] T004 Define domain types and errors in `src/domain/types.ts`, `src/domain/errors.ts` · S · **Done**: match `contracts/domain.md`
- [x] T005 [P] Address parser in `src/domain/repo-ref.ts` · S · FR-002 · **Done**: `tests/unit/repo-ref.test.ts`
- [x] T006 [P] Paths, roles and seeded numbers in `src/domain/paths.ts`, `src/domain/roles.ts`, `src/domain/random.ts` · S · **Done**: unit tests
- [x] T007 Write the port project in `demo/port/` and its build plugin in `build/demo-snapshot.ts` · M · FR-026 · **Done**: strict type check of the port passes; snapshot built by the shared normaliser
- [x] T008 Snapshot normaliser and demo source in `src/source/normalize.ts`, `src/source/demo.ts` · S · FR-005, FR-026 · **Done**: `tests/unit/normalize.test.ts`
- [x] T009 Districts and budget in `src/layout/districts.ts` · M · FR-011, FR-014 · **Done**: one file, flat, dominant `src`, monorepo and 10,000 files covered by tests
- [x] T010 Blocks, streets, archipelago and graph in `src/layout/island.ts`, `src/layout/archipelago.ts`, `src/layout/graph.ts`, `src/layout/index.ts` · L · FR-012, FR-013 · **Done**: `tests/unit/layout.test.ts` proves stable hash, no overlap, full reachability
- [x] T011 Routes with rounded corners and height queries in `src/layout/route.ts`, `src/layout/clearance.ts` · M · FR-018 · **Done**: `tests/unit/route.test.ts`: samples stay on road or bridge
- [x] T012 Address codec in `src/app/address.ts` · S · FR-022 · **Done**: round trip for Unicode and reserved characters

**Checkpoint**: pure rules proven without a browser.

## Phase 3: User Story 6 and the first frame (P0) 🎯 highest visual risk

**Independent Test**: the demo city renders and one resident completes the loop.

- [x] T013 [US6] Residents on a fixed clock in `src/simulation/clock.ts`, `src/simulation/residents.ts` · M · FR-023 · **Done**: `tests/unit/simulation.test.ts`: equal seeds, full cycle
- [x] T014 [US1] Stage, loop, quality ladder and disposal in `src/scene/stage.ts`, `src/scene/quality.ts` · M · FR-027 · **Done**: hidden tab stops frames; memory returns to baseline
- [x] T015 [US1] Shared shading, sky, water and ground in `src/scene/themes/harbour/` · L · FR-001 · **Done**: panorama frame reviewed
- [x] T016 [US1] Building types and façade shader in `src/scene/themes/harbour/buildings.ts` · L · FR-013 · **Done**: street frame reviewed
- [x] T017 [US6] People and quay furniture in `src/scene/themes/harbour/people.ts`, `src/scene/themes/harbour/dressing.ts` · M · FR-023 · **Done**: steps and turning visible in captured frames

**Checkpoint**: first reviewed frame in a real browser.

## Phase 4: User Story 1 - The demo walk (P0) 🎯 MVP

**Independent Test**: scenario 1–3 of quickstart.md with the API blocked.

- [x] T018 [US1] Syntax, imports, exports and tokens in `src/code/analyze.ts`, `src/code/lexer.ts`, `src/code/lines.ts`, `src/code/document.ts` · M · FR-017, FR-020 · **Done**: comment, string, re-export and TSX cases pass
- [x] T019 [US1] Resolution in `src/code/resolve.ts` · S · FR-017 · **Done**: cycle, ambiguity, root escape, partial tree pass
- [x] T020 [US1] Navigation state and controller in `src/app/controller.ts`, `src/app/store.ts` · L · FR-009, FR-021 · **Done**: `tests/unit/controller.test.ts` with a fake stage
- [x] T021 [US1] Camera rig and flights in `src/scene/camera.ts`, `src/scene/viewpoints.ts` · L · FR-015, FR-018, FR-019 · **Done**: clearance test over all demo routes; interruption keeps the pose
- [x] T022 [US1] Courier and thread in `src/simulation/courier.ts`, `src/scene/themes/harbour/thread.ts` · M · FR-018 · **Done**: transit frame reviewed
- [x] T023 [US1] Shell and landing with a still of the scene in `src/ui/App.tsx`, `src/ui/Landing.tsx`, `public/poster.webp` · M · FR-001 · **Done**: typing works before the scene is ready
- [x] T024 [US1] Inspector and seam transition in `src/ui/Inspector.tsx`, `src/ui/SourceView.tsx` · L · FR-006, FR-016 · **Done**: threshold frame reviewed; browser test finds the panel rule at the seam's end
- [x] T025 [US1] Address labels, invitation and route view in `src/scene/labels.ts`, `src/ui/Hud.tsx` · M · FR-020 · **Done**: scenario US1.7 passes
- [x] T026 [US1] Browser test of the walk in `tests/e2e/demo-walk.spec.ts` · M · SC-001, SC-002 · **Done**: passes with zero API requests

## Phase 5: User Story 4 - Return and share (P0)

- [x] T027 [US4] History with scroll and pose in `src/app/history.ts` · M · FR-021 · **Done**: SC-003 asserted in the browser
- [x] T028 [US4] Copy link and restore in `src/ui/Hud.tsx`, `src/app/controller.ts` · S · FR-022 · **Done**: fresh context restores file and line
- [x] T029 [US4] Interruption, repeat and rapid selection in `tests/e2e/return.spec.ts` · M · FR-019, FR-021, SC-003, SC-007 · **Done**: passes

## Phase 6: User Story 3 - Find any file (P0)

- [x] T030 [P] [US3] Ranked path search in `src/app/search.ts` · S · FR-014 · **Done**: unit test on 10,000 paths
- [x] T031 [US3] Search field and result list in `src/ui/Search.tsx` · M · FR-015 · **Done**: keyboard use in a browser test
- [x] T032 [US3] Grouped buildings and folder list in `src/ui/GroupList.tsx` · S · FR-014 · **Done**: file opened through a group in a browser test

## Phase 7: User Story 2 - Real repositories (P0)

- [x] T033 [US2] GitHub client, error mapping and bounded SHA cache in `src/source/github.ts`, `src/source/cache.ts` · L · FR-004, FR-007, FR-009 · **Done**: fake transport tests for 403, 404, 409, 429, network, request counts
- [x] T034 [US2] Decoding and refusals in `src/source/content.ts` · S · FR-006 · **Done**: tests for UTF-8, binary, LFS, size, symlink, submodule
- [x] T035 [US2] Loading stages, failures and vanished snapshots in `src/ui/Notices.tsx` · M · FR-003, FR-007 · **Done**: browser tests with intercepted answers
- [x] T036 [US2] Partial trees and folder loading in `src/source/github.ts`, `src/ui/PartialTree.tsx` · M · FR-008 · **Done**: unit and browser test
- [x] T037 [US2] Last-commit marks and links to GitHub in `src/ui/Legend.tsx`, `src/domain/links.ts` · S · FR-005, FR-010 · **Done**: link escaping tested
- [x] T038 [US2] Live check of `xand0dev/VoidBar` and a small TypeScript project, recorded in `docs/STATUS.md` · S · SC-006 · **Done**: observations written down

## Phase 8: User Story 5 - Any input, any screen (P0)

- [x] T039 [US5] Text mode and context loss in `src/ui/FolderBrowser.tsx`, `src/app/controller.ts` · M · FR-024 · **Done**: browser test without WebGL2
- [x] T040 [US5] Reduced motion as a cut in `src/scene/stage.ts` · S · FR-024 · **Done**: browser test
- [x] T041 [US5] Focus order, shortcuts, live announcements in `src/ui/` · M · FR-024 · **Done**: keyboard-only browser test
- [x] T042 [US5] Small-screen composition and touch in `src/ui/styles.css`, `src/scene/camera.ts` · M · FR-015, FR-024 · **Done**: 390 px frames reviewed; source scroll leaves the camera still

## Phase 9: Release

- [x] T043 [P] Content security policy and hostile-text test in `index.html`, `tests/e2e/trust.spec.ts` · S · FR-025 · **Done**: markup file creates no element
- [x] T044 Performance pass with readings in `docs/STATUS.md` · M · FR-027, SC-004, SC-005 · **Done**: device, browser, size and numbers recorded
- [x] T045 Legend in `src/ui/Legend.tsx` · S · FR-010, FR-013, FR-023 · **Done**: names simulation, height, types, marks
- [x] T046 Visual pass: capture four frames, fix the worst fault, capture again · M · SC-008 · **Done**: fault and fix noted in `docs/STATUS.md`
- [x] T047 Check 390, 1440 and 9:16 · S · FR-024 · **Done**: frames reviewed
- [x] T048 [P] README with own frame, legend, limits, privacy in `README.md` · S · **Done**: commands in it were run
- [x] T049 Publish to Pages and verify the live address · M · SC-006 · **Done**: assets load, demo, real repository and reload of a deep link checked live
- [x] T050 [P] Hand-over for a second engineer in `docs/SECOND_SESSION.md` · S · **Done**: paths, base commit and acceptance are exact

## Dependencies

- Setup → Foundation → US6 and first frame → US1. US4 needs US1. US3 needs T020. US2 needs T008 and T020.
- US5 runs through all stories and is closed last. Release needs all P0 stories.
- Parallel: T005, T006 and T012; T030 with T027; T033 with T031; T043, T048 and T050.

## Coverage of P0 requirements

| Requirement | Tasks | Check |
|---|---|---|
| FR-001 | T015, T023 | e2e, frame |
| FR-002 | T005 | unit |
| FR-003 | T035 | e2e |
| FR-004 | T033 | unit |
| FR-005 | T008, T037 | unit |
| FR-006 | T024, T034 | unit, e2e |
| FR-007 | T033, T035 | unit, e2e |
| FR-008 | T036 | unit, e2e |
| FR-009 | T020, T033 | unit |
| FR-010 | T037, T045 | unit, review |
| FR-011 | T009 | unit |
| FR-012 | T010 | unit |
| FR-013 | T010, T016, T045 | unit, frame |
| FR-014 | T009, T030, T032 | unit, e2e |
| FR-015 | T021, T031, T042 | e2e |
| FR-016 | T024 | e2e, frame |
| FR-017 | T018, T019 | unit |
| FR-018 | T011, T021, T022 | unit, frame |
| FR-019 | T021, T029 | unit, e2e |
| FR-020 | T018, T025 | unit, e2e |
| FR-021 | T020, T027, T029 | unit, e2e |
| FR-022 | T012, T028 | unit, e2e |
| FR-023 | T013, T017, T045 | unit, frame |
| FR-024 | T039–T042, T047 | e2e, frame |
| FR-025 | T002, T043 | lint, e2e |
| FR-026 | T007, T008 | unit, e2e |
| FR-027 | T014, T044 | e2e, reading |

## Implementation strategy

Retire the visual risk first (Phase 3), then finish the demo walk as a releasable preview. Real repositories follow,
because the demo uses the same path. When time is short, drop building types, dressing and crowd before anything in
Phases 4–8.
