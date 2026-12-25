# Implementation Plan: Pull Request Map

**Spec**: [spec.md](spec.md) · **Stack**: as in 001, no new dependency

## Decisions

**Facts, not text.** Each file is read once and reduced to what other files can learn from it: whom it imports and by
which names, which lines stand behind each name it exports, and which of those lines nobody outside can see. A pull request
is then a question to these facts: which lines were touched, which names stand on them, who asked for those names. Files that
only pass a name on are looked through, under its new name.

**Three levels.** `broken`: the name is gone. `shape`: the declaration changed. `inside`: the body changed, or something
optional was added. The first version had one level. On real pull requests it named fifty places where two mattered.
Members were the next step: one changed method of a class with forty concerned every file that imports the class. In
`excalidraw/excalidraw#13014` the list went from 84 places to 15.

**Raw files.** `raw.githubusercontent.com` serves any file of a commit without the limit of the API. The owner of the
project approved the second host. The API stays as the way out when that host does not answer.

**A worker reads.** Babel takes 2 to 20 seconds for a large project, so it runs in a worker, two dozen files at a time.
Facts are kept under the SHA of each file, in the cache that already holds answers of the API.

**One question at a time.** The state holds a lens (users, start) or a change. `emphasisOf` turns it into light, arcs, pins and
notes, and the scene knows no more than that. Both looks draw it through the same contract, `setEmphasis`.

**The city steps back.** While there is an answer, windows and lamps of the rest go down. In a large city the arcs would
drown among them otherwise.

## Structure

```text
src/domain/graph.ts            facts of a file, the graph of imports
src/code/facts.ts              one file to its facts
src/code/aliases.ts            names of paths in the settings of a project
src/code/graph.ts              facts to a graph, users and reach
src/code/impact.ts             a change to findings and a route
src/code/guide.ts              a project to a first walk
src/source/patch.ts            patches of GitHub to lines
src/app/atlas.ts               reads a whole project
src/app/reader.ts, facts.worker.ts   parsing outside the main thread
src/app/emphasis.ts            an answer to light
src/app/summary.ts             an answer to Markdown
src/scene/themes/signals.ts    columns and arcs, for every look
src/ui/Brief.tsx, DiffView.tsx the answer in words, the changed lines
demo/change/                   the bundled pull request
```

## Constitution check

| Principle | How | Result |
|---|---|---|
| I. The city never lies | names what was read and what it cannot know; "gone" needs proof | pass |
| II. One authored place | the accent also marks the answer to a question; amended | pass after amendment |
| III. Same snapshot, same city | the changed paths are part of the snapshot; same input, same plan; unit test | pass |
| IV. Without mouse, motion or WebGL | all answers are text first; browser tests | pass |
| V. Spend requests like money | three API requests; bulk reading only for an answer; amended | pass after amendment |
| VI. Untrusted text, private reader | one more host, named in the policy, the privacy section and the test; amended | pass after amendment |

Rejected: the archive of a repository (its host does not allow reading from a page), a request per file to the API (sixty an hour),
the TypeScript compiler in the browser (needs the packages of the project), a bot that comments on pull requests (needs a
server and a token).
