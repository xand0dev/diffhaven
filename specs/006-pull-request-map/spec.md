# Feature Specification: Pull Request Map

**Feature branch**: `006-pull-request-map` · **Created**: 2026-12-25 · **Status**: Verified locally
**Builds on**: [005-rebuild-in-blocks](../005-rebuild-in-blocks/spec.md)

## Why

The author asked how to make the site useful and not only beautiful. A city shows at one glance what a list of files
hides: where a change stands and what stands on it. GitHub shows the files that a pull request touches. It does not show
the files that the pull request should have touched.

## User stories

### US1. See what a pull request reaches (P1)

I paste the address of a pull request. The changed files stand in light, arcs lead to the files that import them, and
the places that the change may have forgotten are named beside the city.

**Accepted when**

1. The address field takes a pull request link from any of its tabs, `owner/repo#12`, and an address of this site made of
   `#` and the path of a GitHub page.
2. Changed, new and forgotten files look different, in both looks and without telling colours apart.
3. Imports of a name or a file that is gone come first. Then come imports whose declaration changed. Imports of code
   that changed in its body only, or that got an optional addition, are counted and folded away.
4. Every place opens at the line of the import, with one sentence that says why it is there.
5. The panel says how many files were read, and that a type checker knows more.

### US2. Review in an order that explains itself (P1)

**Accepted when**

1. Files that the most others stand on come first, tests come late, lock files and generated files come last.
2. At each stop the changes are open, with the whole file one press away. **Next** leads on; by boat it is the next voyage.
3. The map can be copied as Markdown, and its link opens the same commit of the same pull request.
4. When the pull request has newer commits than the link, the page says so and offers them.

### US3. Ask who uses a file (P1)

**Accepted when** every open file has the question, the answer shows its direct users on the city with the names they
take, says how many files and tests stand on it altogether, and has an address of its own.

### US4. Know where to start (P2)

**Accepted when** a project offers a short walk (what it says about itself, its way in, the files that most others
import, the file that brings the most together, a test) and each stop gives the reason it was chosen.

## Requirements

- **FR-601** A pull request of up to a hundred files takes three API requests. All files are read from
  `raw.githubusercontent.com`, which is not part of the hourly limit.
- **FR-602** The whole project is read only for an answer that needs it, never on a plain visit. It can be left at any
  moment, runs outside the main thread and is kept by the SHA of each file, so a second pull request reads only what differs.
- **FR-603** Path aliases of `tsconfig.json`, `jsconfig.json` and packages of the same repository are followed.
- **FR-604** "Gone" is said only when the file says plainly what it exports and the change took the name out. Any doubt
  lowers the finding or leaves it out.
- **FR-605** When only some members of a class or a type changed, only files that mention them are named, and files that
  build such a value when it needs something new. The member is named too.
- **FR-606** A file of a pull request has a building of its own, up to 150 files, or a third of the city on a phone.
- **FR-607** Everything is there as text without WebGL2, by keyboard, by touch and under reduced motion.
- **FR-608** The bundled pull request forgets places on purpose and needs no request.

## Success criteria

- **SC-601** On merged pull requests of large open projects, where the checks had passed, no import is called broken.
- **SC-602** `vitejs/vite`, 1,700 source files, is answered in under 15 s on a first visit.
- **SC-603** The map costs no more time per frame than the same city without it.
- **SC-604** All journeys of 001 to 005 still pass.

## Not in this feature

Types, calls and values: this is a map of imports, not a compiler. Comments on GitHub. Private repositories. Imports of
other languages.
