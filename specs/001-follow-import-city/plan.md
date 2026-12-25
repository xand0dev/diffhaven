# Implementation Plan: Follow an Import Through a Living City

**Branch**: `001-follow-import-city` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-follow-import-city/spec.md`

## Summary

A static page turns one pinned snapshot of a repository into a deterministic harbour plan, renders it with one
long-lived Three.js renderer, and lets the visitor travel between real source files along resolved imports. The data
path (snapshot, plan, route, history) is pure and tested; the scene is a replaceable theme over it; the DOM shell works
alone when WebGL2 is missing.

## Technical Context

**Language/Version**: TypeScript 6.0 strict, Node 24 LTS for tooling

**Primary Dependencies**: Three.js 0.188, React 19.3, @babel/parser 8 (lazy). Build: Vite 8.4

**Storage**: Cache API for SHA-addressed GitHub answers, bounded; `history.state` for viewpoints

**Testing**: Vitest 5 for rules, Playwright 1.66 (Chromium) on the production build

**Target Platform**: evergreen desktop and mobile browsers with WebGL2; text mode without it; GitHub Pages hosting

**Project Type**: single static web application

**Performance Goals**: 60 fps on a laptop at DPR ≤ 2, 30 fps on a phone; plan for 10,000 entries < 1.5 s

**Constraints**: ≤ 3 requests before geometry; initial JS ≤ 350 kB gzip; ≤ 60 draw calls (125 with the mirror since 003, 220 with the wave transforms since 004); no lights or shadow maps; one light pass since 002

**Scale/Scope**: up to 100,000 tree entries, 1,200 individual buildings (350 on small screens), 24 islands

## Constitution Check

| Principle | Design answer | Gate |
|---|---|---|
| I. The city never lies | `SnapshotId` travels with plan, source and links; unresolved imports carry reasons; demo has its own id | pass |
| II. One authored place | one theme module and one shading model; amber reserved by contract | pass |
| III. Same snapshot, same city | `layout` and `simulation` are pure; lint bans clocks and `Math.random` there | pass |
| IV. Works without mouse, motion, WebGL | navigation lives in the controller; the scene is an optional listener | pass |
| V. Frames and requests | instancing, shader windows, quality ladder, SHA cache, epochs and aborts | pass |
| VI. Untrusted text | text nodes only, CSP, host allowlist in one client | pass |
| VII. Seen in a browser | browser tests on the build and reviewed captures | pass |

Repeated after design: pass, no exceptions.

## Architecture

```mermaid
flowchart LR
  URL[Address and history] --> C[App controller]
  UI[React shell] <--> C
  C --> S{SnapshotSource}
  S --> D[Bundled demo]
  S --> G[GitHub REST]
  D & G --> N[normalise] --> SN[Snapshot]
  SN --> L[layout: plan, graph, route]
  C --> K[code: parse, resolve, tokens]
  SN --> K
  K --> C
  L --> SIM[simulation: residents, courier]
  L --> ST[scene: stage, camera, theme]
  SIM --> ST
  C -- commands --> ST
  ST -- arrived, picked, taken over --> C
```

The controller is a plain class with a store; React subscribes and sends intentions. The stage receives commands and
returns events. When there is no stage, the controller completes the same transitions immediately. This keeps text
mode from becoming a second product.

### Navigation

```mermaid
stateDiagram-v2
  [*] --> Landing
  Landing --> Loading: submit, demo, link
  Loading --> Overview: snapshot ready
  Loading --> Inspect: link names a file
  Loading --> Failed: error
  Failed --> Loading: retry, other address
  Failed --> Landing: back
  Overview --> Approach: open file
  Approach --> Inspect: arrived or skipped
  Approach --> Overview: back
  Inspect --> Transit: follow import
  Transit --> Inspect: arrived or skipped
  Transit --> Paused: visitor drags
  Paused --> Transit: continue
  Paused --> Inspect: back to departure
  Transit --> Inspect: escape or back
  Inspect --> Overview: overview, or back to it
  Overview --> Loading: other repository
```

### City plan

1. **Districts**: root files form the wharf; top-level folders form islands. A folder with more than half of the files is opened
   one level. Beyond 24 islands the smallest share an outer island.
2. **Budget**: when files exceed the budget, the smallest files of the largest folders are grouped, one group per folder.
3. **Quarters**: each folder forms blocks of at most 10 plots, two rows back to back around a courtyard.
4. **Streets**: rows of blocks alternate with streets; two avenues and alleys join them; the outer ring is the quay.
5. **Archipelago**: islands attach to a placed neighbour by a straight bridge; candidates are ranked by distance to the wharf.
6. **Graph**: doors, crossings and bridge heads become nodes. Shortest paths use A*; corners are rounded inside the road.

### Picture

Three frames lead the work. *Panorama*: low over dark water, quay in front, sky left empty for the title. *Street*: eye
height, façades on both sides, a person for scale. *Threshold*: an entrance with its seam open beside the source panel.
The shared shading model, reflections and quality ladder are described in [research.md](research.md) R5.

Quality falls in this order: pixels, reflections, crowd density (see [010](../010-any-frame/plan.md)). Selection and the thread never degrade.

## Budgets

| Budget | Limit | Check |
|---|---|---|
| Requests before geometry | 3 cold, 2 by link | unit test with a counting transport |
| Initial JS, gzip | 350 kB; parser and demo in separate chunks | build report |
| Draw calls | 60 | `renderer.info` in a browser test |
| Plan, 10,000 entries | 1.5 s | unit test |
| Median frame, laptop, 1440 × 900 | 18 ms | recorded in `docs/STATUS.md` |
| Cached answers | 400 entries | unit test |

## Risks

See the table in [research.md](research.md#open-risks). The three to retire first are the look of the first frame, camera
clearance on arbitrary cities, and the anonymous request limit.

## Project Structure

### Documentation (this feature)

```text
specs/001-follow-import-city/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  tasks.md
├── checklists/   requirements.md  experience.md
└── contracts/    domain.md  urls.md  github-rest.md  theme.md
```

### Source Code (repository root)

```text
demo/port/              source of the bundled demo; data, never imported by the app
build/                  Vite plugin that turns demo/port into a snapshot
src/
├── domain/             types, address parsing, paths, seeded numbers
├── source/             snapshot contract, normaliser, demo, GitHub client and cache
├── code/               parsing, import resolution, tokens
├── layout/             districts, blocks, archipelago, street graph, routes
├── simulation/         fixed clock, residents, courier
├── scene/              stage, camera, labels, themes/harbour
├── app/                controller, store, address codec
└── ui/                 shell, landing, inspector, search, legend, styles
tests/unit  tests/e2e
.github/workflows/      verify.yml, called by ci.yml (pull requests) or by hand; pages.yml (main)
```

**Structure Decision**: one package. Boundaries are enforced by ESLint import rules rather than by workspaces, which
would add tooling without adding isolation at this size.

## Alternatives considered

| Choice | Instead of | Reason |
|---|---|---|
| Three.js directly | React Three Fiber | one owner for the frame loop and disposal; React stays out of per-frame work |
| Hash routes | path routes with a 404 fallback | reloads work on Pages without tricks |
| Controller with a small store | state library | one screen and one state machine |
| Vite plugin for the demo | committed JSON | the demo cannot drift from its readable source |

## Complexity Tracking

No violations.
