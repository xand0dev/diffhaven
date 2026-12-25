# Feature Specification: Follow an Import Through a Living City

**Feature Branch**: `001-follow-import-city`

**Created**: 2026-12-24

**Status**: Ready for planning

**Input**: "Paste a public project URL. See its districts. Notice a lit window, approach it, read the real file.
Choose a local import. A tiny courier carries a light across the bridge; the camera follows into the next
file. Return to the same line and the same view."

**Priorities**: P0 ships in this feature. P1 and P2 are described for the roadmap and do not gate the release.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Arrive and take the demo walk (Priority: P0)

A visitor opens the link and sees a living harbour at once, with one address field. Without typing, they
start the demo, approach a named building, read a real TypeScript file, follow its import across the water
to the next file, and return to the line they left.

**Why this priority**: This walk is the product. It must work with no network quota and be recordable in one take.

**Independent Test**: With the GitHub API blocked, complete landing → demo → `dispatch.ts` → follow import →
`ferry.ts` → Back using only the visible controls.

**Acceptance Scenarios**:

1. **Given** a first visit, **When** the page opens, **Then** the harbour, the title, the address field, `Explore`
   and `Try the demo` are visible and the field accepts typing before the 3D scene is ready.
2. **Given** the landing view, **When** the visitor starts the demo, **Then** the camera descends from roof level
   and the building of `src/harbor/dispatch.ts` is marked with its address and an invitation to open it.
3. **Given** the demo overview, **When** the visitor opens the marked building, **Then** one vertical seam of the
   façade opens and its line becomes the line-number rule of a readable source panel, with part of the city still visible.
4. **Given** `dispatch.ts` is open, **When** the visitor activates `Follow import` on the line importing `nextFerry`,
   **Then** the target path is shown before movement starts, a courier walks the streets and the bridge with the
   lit line behind it, and the camera follows without passing through a building.
5. **Given** the courier arrives, **When** `src/transit/ferry.ts` opens, **Then** the source is positioned at the
   exported `nextFerry`, and at line 1 when an export cannot be found unambiguously.
6. **Given** the visitor arrived by an import, **When** they go back, **Then** `dispatch.ts` is shown at the same line,
   scroll position and camera pose as before departure.
7. **Given** arrival at the target, **When** the visitor chooses `See the route`, **Then** a view from above shows the
   travelled route and one action returns to the source.

---

### User Story 2 - Walk through a real public repository (Priority: P0)

A visitor pastes a public GitHub address and explores that project the same way, at one pinned commit.

**Why this priority**: "What does my project look like?" is the question the product exists to provoke.

**Independent Test**: Load a small public TypeScript repository and `xand0dev/VoidBar`, open a file in each,
and compare text and commit with GitHub.

**Acceptance Scenarios**:

1. **Given** `owner/repo` or an HTTPS address of a repository root on github.com, optionally ending in `.git` or `/`,
   **When** it is submitted, **Then** the actual loading stage is named and the city appears after at most 3 API requests.
2. **Given** any other address, **When** it is submitted, **Then** an explanation appears beside the field and no request is made.
3. **Given** a loaded city, **When** a file is opened, **Then** its text matches the pinned commit and `Open on GitHub`
   leads to the same commit, path and line.
4. **Given** a repository in a language without import support, **When** a file is opened, **Then** the source is readable,
   the panel says that import travel is not available for that language, and no link is drawn.
5. **Given** a commit whose changed-file list is known, **When** the city is shown, **Then** only listed files present in
   the tree are marked and the legend calls the list "last commit", noting when it may be partial.

---

### User Story 3 - Find any file (Priority: P0)

A visitor who knows a file name finds its building without exploring by eye.

**Why this priority**: It is the only dependable way into a large city and the main path for keyboard users.

**Independent Test**: In a synthetic 10,000-file city, search for a file housed in a grouped building and open it.

**Acceptance Scenarios**:

1. **Given** a city, **When** the visitor types part of a path, **Then** matching paths are listed, best match first, and
   can be chosen by keyboard, touch or mouse.
2. **Given** a file inside a grouped building, **When** it is chosen, **Then** the visitor is taken to that group's address
   and the file opens there under its own path.
3. **Given** a grouped building, **When** it is selected, **Then** the panel states how many files it holds and lists them.

---

### User Story 4 - Return and share (Priority: P0)

A visitor can leave any journey, retrace it, and send someone the exact place.

**Why this priority**: Without a dependable way back, moving between files is disorientation, not navigation.

**Independent Test**: Run select → read → follow → interrupt → repeat → Back; copy the link into a fresh browser.

**Acceptance Scenarios**:

1. **Given** a flight, **When** the visitor drags, presses Escape or activates `Skip`, **Then** a drag hands over the camera
   from its current pose without a jump, Escape returns to the departure file, and `Skip` opens the target.
2. **Given** any open file, **When** Escape, the browser's Back or the on-screen Back is used, **Then** all three produce
   the same previous place.
3. **Given** a copied link, **When** it is opened in a fresh browser or reloaded, **Then** the same snapshot, file and line are restored.
4. **Given** a path with spaces, `#`, `?`, `%` or non-Latin characters, **When** its link is copied and opened, **Then** the same file opens.
5. **Given** a link to a commit that no longer exists, **When** it is opened, **Then** the visitor is told and offered an
   explicit action to open the current version; it is never opened silently.

---

### User Story 5 - Use it without motion, mouse or 3D (Priority: P0)

A visitor who prefers reduced motion, uses only a keyboard or a phone, or has no WebGL2 gets the same journey.

**Why this priority**: The core value is reading connected source. The 3D scene is one way to present it.

**Independent Test**: Repeat story 1 by keyboard only, with reduced motion, at 390 px wide, and with WebGL2 disabled.

**Acceptance Scenarios**:

1. **Given** reduced motion, **When** an import is followed, **Then** the view cuts to the target, which is highlighted, with no flight.
2. **Given** no WebGL2 or a lost context, **When** the product is used, **Then** search, folder browsing, reading, import
   following, Back and links work as text and the missing city is explained.
3. **Given** a 390 px wide touch screen, **When** a file is open, **Then** the source is readable, part of the city stays
   visible, and scrolling the source does not move the camera.
4. **Given** keyboard use, **When** focus moves, **Then** it is always visible, enters the source panel on opening and
   returns to a sensible control on closing.

---

### User Story 6 - Feel that people live here (Priority: P0, minimal)

Residents walk a repeating route, so the harbour reads as a place and gives human scale.

**Why this priority**: It separates a city from a bar chart, but one good route is enough.

**Independent Test**: Watch the demo for two minutes and see one resident leave a door, wait at the pier, cross a bridge and go home.

**Acceptance Scenarios**:

1. **Given** a running city, **When** a resident is observed, **Then** it exits a building, walks beside the road, turns its
   body at corners, alternates steps, waits at a pier, crosses a bridge and returns, and the cycle repeats.
2. **Given** the same snapshot, **When** the city is opened twice, **Then** residents start from the same places.
3. **Given** the legend, **When** it is read, **Then** residents are named as artistic simulation, not visitors or activity.

---

### Later stories

- **P1 · Drafting table**: switch the city to an architectural drawing without changing the viewpoint.
- **P1 · Scheduled ferry**: a queue gathers at the pier and thins when the ferry leaves.
- **P1 · One change**: inspect one real commit with its paths lit.
- **P1 · Reel and badge**: a short automatic vertical tour, an interface-free mode, and a README badge link.
- **P2 · Time**: scrub between snapshots with stable plots; compare two commits.
- **P2 · Languages**: file relations for more languages, only where they can be resolved truthfully.
- **P2 · Authors on request**, additional transport.

### Edge Cases

- Repository with no commits, no files, one file, a flat list, or nearly everything inside `src`.
- Incomplete tree from GitHub: the count is called partial and folders can be loaded on request.
- Repository missing or private: the two cannot be distinguished, and the message says so.
- Request limit reached: the message gives the reset time and offers the demo; nothing retries by itself.
- Network loss while loading, and while opening one file in a loaded city.
- A second repository is submitted while the first is loading: the first never appears afterwards.
- Empty file, file above the preview limit, binary, Git LFS pointer, symbolic link, submodule, invalid text encoding.
- File text or a file name that looks like markup or script.
- Import inside a comment or string, import cycle, re-export, path leaving the repository, several equally valid targets.
- Import whose target is the file itself or shares the same grouped building.
- Rapid clicks on several buildings; Back during a flight; tab hidden during a flight.
- An extremely large generated file must not dominate the skyline.

## Requirements *(mandatory)*

### Functional Requirements

**Arrival and data**

- **FR-001**: The first screen MUST show the harbour (live or a still of the same scene), the promise “Walk through your
  code.”, one address field, `Explore` and `Try the demo`; input MUST work before the 3D scene is ready.
- **FR-002**: The system MUST accept `owner/repo` and HTTPS root addresses of public github.com repositories, with
  optional `.git` and trailing slash, and MUST reject everything else before any request.
- **FR-003**: Loading MUST name the stage actually in progress and MUST NOT show invented percentages.
- **FR-004**: Geometry for a cold repository MUST need at most 3 API requests; each opened file at most 1 more.
- **FR-005**: The city, the source and all outbound links of a view MUST refer to one pinned commit.
- **FR-006**: Source MUST be loaded only when a file is opened. Text up to 128 KiB is previewed. Larger, binary, LFS,
  symlink and submodule entries MUST get a card with the reason, and regular files a link to GitHub.
- **FR-007**: Failures MUST be distinguished: invalid address, missing or private, empty, rate limited with reset time,
  refused, network, vanished snapshot, malformed answer. Each MUST offer a next action.
- **FR-008**: Incomplete trees MUST be labelled partial and folders MUST be loadable on request.
- **FR-009**: A stale response MUST NOT change a newer view. Immutable results MUST be reused within a bounded cache.
- **FR-010**: Files listed in the pinned commit MUST be marked as "last commit", never as activity or history.

**The city**

- **FR-011**: Folders MUST form islands and quarters, root files the central wharf. A dominant folder MUST be opened one
  level further. Single-file, flat and many-package repositories MUST produce connected cities.
- **FR-012**: The same snapshot MUST always produce the same plan. Buildings MUST NOT overlap each other, streets or
  water, and every door MUST be reachable from every other door.
- **FR-013**: Building type MUST reflect file role (source, documentation, test, resource, group) and height a bounded
  logarithm of size. The legend MUST explain type, height, marks and simulation.
- **FR-014**: At most 1,200 individual buildings are shown on desktop and 350 on small screens; the remainder MUST be
  grouped by folder with a visible count and an openable list. Every received path MUST be searchable.

**Movement**

- **FR-015**: Visitors MUST be able to turn and zoom within limits and select a building by click, tap, search or keyboard.
- **FR-016**: Opening a file MUST connect façade and text: a seam opens and its line becomes the line-number rule.
- **FR-017**: Relative static imports (since 006 also aliases from the project's settings) and re-exports in JavaScript and TypeScript files MUST be offered only when found by
  syntax, and followed only to one unambiguous file. Ambiguous targets MUST offer a choice; others MUST state why not.
- **FR-018**: Following an import MUST name the target first, then move a courier door to door along streets and bridges,
  with the camera slightly behind, looking ahead, easing at both ends and never entering a building.
- **FR-019**: Long routes MUST rise above the roofs and show the direction of the target. Every flight MUST be skippable.
- **FR-020**: The target MUST open at the imported export when unambiguous, otherwise at line 1. The travelled route MUST
  be viewable from above.
- **FR-021**: Back, Escape and the browser's Back MUST agree and restore file, line, scroll and camera pose. Only opening a
  place creates a history entry. Manual input during a flight MUST take over without a jump.
- **FR-022**: `Copy link` MUST produce an address that restores snapshot, file and line after reload and contains no source.
- **FR-023**: At least one resident route MUST loop as described in story 6, independent of the courier.

**Access and trust**

- **FR-024**: Story 1 MUST be completable by keyboard, by touch at 390 px, under reduced motion, and without WebGL2.
  Beside or above an open source panel at least 30 % of the viewport MUST still show the city.
- **FR-025**: Repository content MUST only ever be displayed as text, and the page MUST contact only its own site and the GitHub API.
- **FR-026**: The demo MUST be the bundled source of a small port project, load without the API, use the same rules as real
  repositories, and be labelled as a demo without commit hashes or GitHub links.
- **FR-027**: Rendering quality MUST fall before smoothness does, and rendering MUST stop while the page is hidden.
  A change of quality or of the window MUST NOT show an empty picture.

### Key Entities

- **Repository reference**: owner and name, or the demo and its version.
- **Snapshot**: one immutable set of files with its identity, completeness and known last-commit paths.
- **File record**: path, content identity, kind, size.
- **City plan**: islands, quarters, plots, doors, streets, bridges and piers derived from a snapshot.
- **Import link**: place in the source, written specifier, and resolution (one target, several, or a reason why none).
- **Place**: snapshot, file, line, scroll and viewpoint; the unit of history and sharing.
- **Journey**: departure, destination, route and progress.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From the landing view, the demo walk to the second file takes at most 3 activations and can be finished within 25 seconds.
- **SC-002**: The walk finishes with the GitHub API unreachable and makes zero requests to it.
- **SC-003**: Going back restores the exact line, scroll within 2 px, and camera position within 0.1 m.
- **SC-004**: A 10,000-entry tree becomes a plan in under 1.5 s on the test laptop, and its plan is identical for shuffled input.
- **SC-005**: On the test laptop the demo holds a median of at least 55 frames per second at 1440 × 900. The phone target is
  30 and stays unverified until measured on a device.
- **SC-006**: Every P0 acceptance scenario has a passing automated check or a recorded manual observation.
- **SC-007**: A copied link restores the same file and line in a fresh browser in 100 % of tested paths, including Unicode and reserved characters.
- **SC-008**: Someone shown only the captured frames can point to the next place to go and to the way back.

## Assumptions

- Visitors are developers on current evergreen browsers. Interface language is English.
- GitHub's anonymous limit (60 requests per hour and address) is accepted; there is no sign-in to raise it.
- "Small screen" means a viewport up to 760 px wide.
- Mobile landscape is supported but not tuned.
- The user explicitly allowed publishing the repository, CI and Pages. The author chose the MIT licence on 2026-12-25.

## Clarifications

### Session 2026-12-24

Answered from the author's brief; items marked *assumed* are reversible decisions made without asking.

- Q: What do Back and Escape do during a flight? → A: Both return to the departure file. A drag hands over the camera and
  leaves `Continue` and `Back` on screen. *(assumed)*
- Q: When is the history entry for the target created? → A: At departure, so Back during a flight means "return". *(assumed)*
- Q: What is a "dominant folder"? → A: One holding more than half of the files and at least two subfolders; it is opened one
  level, at most twice. *(assumed)*
- Q: How are two files with the same stem resolved, such as `ferry.ts` and `ferry.js`? → A: Exact path, then file with a
  known extension, then folder index. Several matches within one step are ambiguous and offered as a choice. A written `.js` that does not exist may stand for the `.ts` beside it, as TypeScript itself allows. *(assumed)*
- Q: When is a route "long"? → A: When it exceeds 260 m of street. The camera then rises above the roofs. *(assumed)*
- Q: Can a grouped building be split in the scene? → A: In P0 it opens as a list in the panel; its files are addressed
  through the group's door. Splitting geometry is P1. *(assumed)*
