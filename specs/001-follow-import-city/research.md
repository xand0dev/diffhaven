# Research: decisions and evidence

Checked on 2026-12-24 against primary sources and the live API. Versions come from the npm registry and the
GitHub releases API on that date.

## R1. Three requests are enough, and a shared link needs two

- **Decision**: Cold load is `GET /repos/{o}/{r}` → `GET /repos/{o}/{r}/commits/{ref}` →
  `GET /repos/{o}/{r}/git/trees/{treeSha}?recursive=1`. A link already carries a commit SHA and skips the first.
- **Evidence**: A browser-style request to `api.github.com` returned `access-control-allow-origin: *` and exposed
  `X-RateLimit-Remaining`, `X-RateLimit-Reset` and `Retry-After`, so a static page can call it and explain limits. The
  anonymous limit was 60. The commit answer includes `commit.tree.sha` and `files`, so the last-commit marks are free.
- **Rejected**: a proxy with a token (secret and server), archive download (whole source, no CORS), per-file commit
  dates (one request per building).

## R2. Trees can be truncated, blobs can be huge

- **Decision**: Respect `truncated`, label the city partial, and load folders on request by their tree SHA. Check mode and
  size from the tree entry before asking for a blob; preview at most 128 KiB.
- **Evidence**: The trees documentation gives a limit of 100,000 entries and 7 MB for recursive answers and recommends
  fetching sub-trees one at a time. The blobs documentation allows up to 100 MB, far beyond a readable preview.
- **Rejected**: `raw.githubusercontent.com` for source. It would add a second host and sits outside the brief's boundary.

## R3. Cache by immutability

- **Decision**: Requests addressed by a full SHA (commit, tree, blob) go through the browser Cache API with an entry cap;
  branch lookups are never cached. Identical concurrent reads share one promise.
- **Rationale**: SHA-addressed objects cannot go stale. Reload and Back then cost no quota.
- **Rejected**: `localStorage` (small, synchronous); conditional requests (anonymous 304 answers still count).

## R4. Plan streets first, houses second

- **Decision**: Each island is a set of block rows between streets. Rows are joined by two avenues and by alleys. Doors
  face a street and own a node on it. Every new island is attached to an existing one by a straight bridge.
- **Rationale**: Reachability and non-overlap follow from construction rather than from repair passes. Rectangular quays
  also suit a working harbour.
- **Rejected**: squarified treemap (area reads well but has no streets or doors), force layout (unstable), Voronoi
  parcels (streets need post-processing).

## R5. Light without lights

- **Decision**: One authored shading model shared by every material: a soft sky dome, a warm band on the horizon, height
  haze, and windows computed in the façade shader. No Three.js lights, shadow maps or post-processing passes. Before
  sunrise there is no sun, so contact darkening replaces cast shadows.
- **Reflections**: the plan is rasterised once into a small height-and-light texture. Water and wet asphalt march that
  texture along the mirrored view ray. This gives stretched, rippled window reflections with no second scene pass, and
  the step count is the first quality lever.
- **Rejected**: `Reflector` (doubles the scene), environment maps (no parallax at street level), bloom (listed as an
  anti-goal; glow is drawn where a lamp is).

## R6. Picking on the plan, not on triangles

- **Decision**: One `InstancedMesh` per building type; the plot index is the instance id. The pointer ray is tested against
  plot boxes from the plan.
- **Rationale**: The result is the same instance id a mesh raycast yields, it is a pure tested function, and it stays valid
  when the visual theme changes. The same data answers "how high is the city here" for camera clearance.

## R7. Syntax decides what is an import

- **Decision**: `@babel/parser` 8, loaded on first use, with TypeScript and JSX. Only `ImportDeclaration`,
  `ExportNamedDeclaration` with a source and `ExportAllDeclaration` with relative specifiers become links. A written `.js`
  may stand for `.ts` as TypeScript's own ESM rule allows.
- **Rejected**: regular expressions (comments and strings give false streets), the TypeScript compiler in the browser
  (size), alias guessing.

## R8. Toolchain

| Package | Version | Note |
|---|---|---|
| Node | 24 LTS (`>=24.11`) | Babel 8 needs `>=24.11` on this line; the lockfile is npm's |
| Vite / plugin-react | 8.4 / 6.4 | base `/diffhaven/` |
| TypeScript | 6.0 | 7.1 is current, but typescript-eslint 8.77 supports `<6.1` |
| Three.js | 0.188 | WebGL2 renderer, no addons |
| React | 19.3 | DOM shell only |
| Vitest / Playwright | 5.1 / 1.66 | unit rules / production build |
| Actions | checkout 7, setup-node 7, configure-pages 6, upload-pages-artifact 5, deploy-pages 5 | official only |
| Fonts | Familjen Grotesk, Commit Mono | SIL OFL 1.1, self-hosted |

`specify` 1.1.3 was already installed. It creates the feature folder but no branch, so the branch was made by hand.

## R9. What comparable projects do after the first view

- **labsobsidian/gitcity** (README read): language-coloured neon towers, free flight, an inspector with file size and a
  link out. It needs a server for GitHub access. The visitor's next step is to look at another building.
- **benogoulart/GitCity** (README read): a broad plan with metrics, time travel and AI on a server stack. Several listed
  items are roadmap. Dependencies are drawn as lines between buildings.
- **CodeCity-style tools** in general map metrics to height and stop at the skyline.
- **Gap taken here**: a building opens into real source, and a dependency is a walk with a departure, an arrival and a
  way back. No metrics, no neon, no server.
- **Rise of Digital** (Awwwards text only): a world joined by continuous changes of scale. What is kept is the principle
  that scale changes without a cut. **Persona City** could not be read from a primary source, so nothing is claimed about it.

## Open risks

| Risk | Signal | Response |
|---|---|---|
| The scene looks like coloured boxes | first captured frame | art direction precedes features; cut types, keep light, scale and people |
| Camera meets a wall or a jump on interruption | clearance test along all demo routes | one pose representation for flights and manual control |
| Anonymous quota runs out during a demonstration | 403 with remaining 0 | bundled demo, SHA cache, clear reset time |
