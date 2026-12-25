# Diffhaven Constitution

## Core Principles

### I. The City Never Lies

Everything that looks like a fact about a repository MUST come from that repository's data at one
pinned snapshot. The geometry, the source text and every import shown on screen MUST share one commit.
Unknown, partial, unsupported and simulated things MUST be labelled as such: truncated trees, unresolved
imports, partial change lists, the ambient crowd, and the bundled demo, which never carries a Git SHA.

*Verified by*: contract tests on snapshot identity; unit tests for truncated trees and for each unresolved
import reason; a browser test that the legend names the crowd as simulation; review of every UI string
that contains a number.

### II. One Authored Place

Every frame MUST read as the same harbour, whatever its hour or weather. The harbour has three looks: a northern night
in stone and wood, black steel blocks, and a town in Sicily by day. A look changes the material, never the plan or a
meaning. Each look has one accent, amber in the first, red in the second and the magenta of bougainvillea in the third,
reserved for habitation, for the last commit, for the chosen path and for the answer to a question the visitor asked.
In the two dark looks no other saturated hue competes with it. Sicily is full of colour, so there the rule is that
nothing else in the town is magenta. While there is an answer, the rest of the city steps back. In blocks a red sunrise
is the one exception, and it stays in the sky and the haze. Moods change the sky, the air and the water, never the
meaning of the accent. In the northern look moonlight and northern light stay cool. One motif, the lit line, MUST carry
the journey from the address field to the window, the line of code and the bridge; in Sicily it is a line in bloom.
Colour, light and fog of a look live in its theme module. Decoration that explains nothing and hides something is
removed.

*Verified by*: captured frames of the panorama, street, inspector and route reviewed before each release;
colour constants exist only in the theme modules and the CSS token blocks; the checklist question "does the
frame say where to go and how to return without text?".

### III. Same Snapshot, Same City

Layout MUST be a pure function of repository identity and the set of paths and sizes. Input order, clock,
locale and `Math.random` MUST NOT influence it. The commit SHA MUST NOT seed individual buildings. The
simulation MUST advance in fixed steps from an explicit seed.

*Verified by*: layout hash equality under shuffled input; residents' positions equal after N steps with the
same seed; a lint rule that forbids `Math.random` and `Date.now` in `domain`, `layout` and `simulation`.

### IV. Every Journey Works Without a Mouse, Motion or WebGL

Every P0 action MUST be reachable by keyboard and touch with visible focus and an accessible name. Any
flight MUST be interruptible, skippable and replaced by a cut under `prefers-reduced-motion`. Without
WebGL2 the same search, source reading, import following and history MUST work as text. Scrolling code
MUST never move the camera.

*Verified by*: browser tests for keyboard-only travel, reduced motion, touch viewport and disabled WebGL;
visual check at 390 and 1440 px wide.

### V. Spend Frames and Requests Like Money

A cold public repository MUST need at most three API requests before geometry and one more for each file
opened. No API request is ever made per building. The files of a whole project MAY be read from the raw file host, only when the
visitor asks for an answer that needs them, outside the main thread, and with the progress in view. Immutable objects MUST be cached by SHA, concurrent reads
deduplicated, stale reads aborted, and rate limits reported without automatic retry loops. Buildings are
instanced, windows are shaded rather than modelled, a second scene pass (mirror) and light passes (glow) are
allowed only where the quality governor can give them up, the pixel ratio is capped, hidden tabs stop rendering,
and every GPU resource has an owner that disposes it.

*Verified by*: request-count assertions with a fake transport; draw-call and frame-time readings recorded
in the status document with device, browser, resolution and city size; a test that disposing a city returns
renderer memory counters to their baseline.

### VI. Untrusted Text, Private Reader

Repository names, paths, code and commit messages are hostile input. They MUST be rendered as text only:
no HTML injection, no `eval`, no execution, no following of links or symlinks found in content. The browser
MUST contact only this site, `api.github.com` and `raw.githubusercontent.com`. No accounts, tokens, trackers or analytics exist. Source
code MUST NOT be placed in URLs.

*Verified by*: a content security policy in the built page; a lint rule against raw HTML sinks; a browser
test that opens a file containing markup and asserts that no element was created; review of the host allowlist.

### VII. Done Means Seen in a Browser

A task is complete only when its check has run. Unit tests prove rules; a real browser on the production
build under `/diffhaven/` proves the product. Anything unverified MUST be written down as unverified.
Emulated viewports MUST NOT be reported as device tests.

*Verified by*: all browser tests pass on a machine with a graphics card before a merge; CI runs lint, types, unit
tests, build and a few browser tests; `docs/STATUS.md` separates verified
from unverified claims; `tasks.md` boxes are ticked only with evidence.

## Technical Boundaries

- Static front end only: TypeScript strict, Vite, Three.js on WebGL2, React for the DOM shell.
- No server, database, LLM, paid service or secret, in the browser or in the build.
- Module boundaries: `domain` imports nothing from the DOM, HTTP or Three.js. `layout`, `code` and
  `simulation` depend on `domain` only. `scene` never fetches. `ui` never touches Three.js.
- Per-frame positions never pass through React state.
- Dependencies are pinned by the lockfile. A new runtime dependency needs a recorded reason in `research.md`.
- Out of scope until this document is amended: private repositories, accounts, OAuth, multiplayer.

## Workflow and Quality Gates

1. Work follows Spec Kit: specify, clarify, plan, checklist, tasks, analyze, implement.
2. Behaviour changes update the spec, plan, tasks and tests in the same change.
3. Feature work happens on a branch; `main` receives verified work only and is never force-pushed.
4. The pull-request gate is lint, type check, unit tests, production build and browser tests.
5. Visual changes require looking at captured frames, not only passing tests.
6. When scope must shrink, cut building types, dressing and crowd before interaction, truthfulness or release.

## Governance

This constitution overrides conflicting conventions in the repository. An amendment is a pull request that
states the reason, the effect on existing specs and the version bump: MAJOR when a principle is removed or
redefined, MINOR when one is added or widened, PATCH for wording. Every plan contains a constitution check,
repeated after design. An exception is recorded in the plan's complexity table with the simpler alternative
that was rejected.

**Version**: 1.4.1 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-25
