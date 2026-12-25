# Diffhaven: see what a pull request reaches, in a city you can sail

Paste a pull request or any public GitHub repository. It becomes a 3D harbour city at night: folders are islands, files are buildings, imports are paths you can follow. The city shows **what a change reaches and which files it may have forgotten**, and every building opens into the real source.

**[Open Diffhaven](https://xand0dev.github.io/diffhaven/)** · [Try an unfinished pull request](https://xand0dev.github.io/diffhaven/#/demo/v1?pull=1) · [Take the boat](https://xand0dev.github.io/diffhaven/#/demo/v1?sail=1)

It runs in the browser. There is nothing to install and no account to make. The map understands JavaScript and TypeScript; other languages can be read and explored.

[![A boat passes under a bridge; the harbour is rebuilt out of black and red cubes; arcs of light join the files of a pull request; the camera dives to timetable.ts and its changed lines open](docs/media/diffhaven.webp)](https://xand0dev.github.io/diffhaven/)

| You want to know | Do this |
|---|---|
| Which files may this pull request have missed? | Paste its link |
| In what order should I review it? | **Start the review** |
| What may break if I change this file? | Open it and choose **Who uses it** |
| Where do I start in a project I do not know? | Open the project and choose **Where to start** |

## Map a pull request

GitHub shows the files that a pull request touches. The map also shows the ones it may have missed.

![A city at night. Columns of light stand on the changed files, arcs lead from them to the files that import them, and exclamation marks stand on files that import a name that is gone](docs/media/pull-request.webp)

1. Paste the link of a pull request into the address field, or choose **Try a pull request** for one that is unfinished on purpose.
2. **Look at these** lists files outside the pull request. First come imports of something that is gone, then imports of something that is now declared in another way. Each opens at its line.
3. **Start the review** opens the changes one by one. What the most other files stand on comes first, tests come late, lock files last. **Sail the route** does the same by boat.
4. **Copy as Markdown** gives you the list for a comment, with a link to the map.

Keep this as a bookmark, and it opens the repository or pull request you are looking at on GitHub:

```js
javascript:location='https://xand0dev.github.io/diffhaven/#'+location.pathname
```

![Changed lines of ferry.ts beside its open front, with the next stop of the review one press away](docs/media/review.webp)

## Ask the city

- **Who uses it**, in any open file, lights every file that imports it and lists the names they take.
- **Where to start**, in any project, plans a short first walk: the readme, the way in, the files that most others import, a test. Every stop says why it was chosen.

Both answers have links of their own.

## Take the boat

![A mahogany runabout lies at the pier of dispatch.ts; behind it stand buildings with lit rooms and file names on their walls](docs/media/harbour.webp)

1. Open the site and choose **Take the boat** over the runabout at the quay. The demo is a small port project bundled with the page, so it needs no GitHub requests.
2. Choose a file. Lights mark the way on the water and the boat follows them.
3. Take the helm whenever you like: `W` `A` `S` `D` or the arrow keys, `Shift` to rush, drag to look around. On a phone, use the round pad.
4. At the pier, choose **Read** to open the source.

## Rebuild the city

The cube at the top right takes the harbour apart and builds it again out of black steel, red agents and falling digits. It starts under your boat and runs to the horizon in seven seconds, while you keep sailing. Every building, bridge and door stays where it was. Press again and the harbour comes back.

![A ring of burning red cubes spreads from the boat; behind it the water is steel columns, ahead of it the lamps of the old harbour are still lit](docs/media/rebuild.webp)

![The same pier in blocks: stacks of brushed steel with file names, a red line up the wall of dispatch.ts, red cubes walking on the quay](docs/media/blocks.webp)

The buttons beside it change the hour and the weather (night, sunrise, rain) and switch on the sound of the harbour, which the page makes itself.

![At sunrise the runabout passes two floating lanterns on its way to lighthouse.ts and leaves a long wake](docs/media/under-way.webp)

## Follow an import

1. Choose **Try the demo** and open the marked building, `src/harbor/dispatch.ts`.
2. On line 4, choose **Follow import**. A courier carries the light to `src/transit/ferry.ts`, and the file opens at `nextFerry`.
3. Choose **See the route**, then **Back** twice. You are at the same line with the same view.

`/` finds a file and `Escape` goes back. A copied link opens the same commit, file and line.

![Two figures with lanterns cross a bridge; a thread of light under their feet leads to src/transit/ferry.ts](docs/media/follow-import.webp)

![The front of dispatch.ts is open beside its source; the seam of light becomes the rule along the line numbers](docs/media/inspect.webp)

## What the city shows

| In the harbour | In blocks | In the repository |
|---|---|---|
| Island | Island | Folder. Files at the top level stand on the wharf |
| Glass and concrete building | Stack with a broken top | Source file |
| Colonnade | Steps on all sides | Documentation |
| Saw-tooth roof | Top like a comb | Tests |
| Warehouse | Plain block | Settings, data, images |
| Terrace with many doors | Row of small stacks | Many small files of one folder |
| Height | Height | File size, on a logarithmic scale |
| Light on the roof | Red top | Changed in the last commit |
| Name on the wall | Name on the wall | The file, or the folder of a terrace |
| Thread of light | Line of red cubes | The import you followed |
| Marked water | Marked water | Your course to the file you chose |
| Column of light | Column of red light | A file of the pull request, or of the answer. In pieces: a new file. Beating: it imports something that is gone |
| Arc | Arc | An import, from the file to its user |
| Dark windows | Black steel | Not part of the answer |
| People, boats, waves, lit rooms, weather, northern light | Walking cubes, digits, waves, weather | Nothing. They are scenery |

The same commit always builds the same city.

## Limits

- Imports are read in JavaScript and TypeScript: relative ones, path aliases from `tsconfig.json` or `jsconfig.json`, and packages of the same repository. Other packages are shown as text. Other languages can be read but not travelled.
- The map knows imports, not types or calls. A changed declaration is a reason to look, not an error, and an empty list is no proof. A type checker knows more.
- To answer a question about a whole project the page reads its source files, up to 3,000 of them. That takes from one second to half a minute. The next pull request of the same project reads only what differs.
- GitHub allows 60 anonymous requests an hour from one address. A repository or a pull request takes three; reading files takes none. Answers for a fixed commit are cached in your browser.
- Files over 128 KB, binary files and Git LFS pointers are not shown; the page links to GitHub instead.
- A city has at most 1,200 separate buildings, or 350 on a phone. The smallest files share buildings, and search finds all of them.
- GitHub shortens very large trees. The page says so and loads the missing folders on request.
- The scene wants a GPU. On a slow device it gives up reflections, waves and small objects before it gives up smooth motion.
- Without WebGL2 the page offers folders, search, reading and import links as text.

## Privacy

There is no server, account, tracking or cookie. The page contacts only its own site and two hosts of GitHub, `api.github.com` and `raw.githubusercontent.com`, and a content security policy enforces that. Repository text is never run or treated as markup. A link you copy contains the repository, commit, pull request, path and line, but no source.

## Run it locally

You need Node 24.11 or later.

```bash
npm ci
npm run dev        # http://localhost:5173/diffhaven/
npm run check      # lint, types, unit tests
npx playwright install chromium
npm run e2e        # browser tests against the production build
```

## How it is built

Three.js draws the scene, React draws the interface, and Babel reads the imports in the browser. There are no downloaded models, textures or recordings: buildings, water, boat and sound are made in code. The waves are computed on the GPU from a wind spectrum, and the wake follows the same law that makes real water waves of different length run at different speeds.

The project was planned with [Spec Kit](https://github.com/github/spec-kit) in six steps: [the city](specs/001-follow-import-city/spec.md), [the boat](specs/002-sail-the-harbour/spec.md), [the detail](specs/003-detail-the-harbour/spec.md), [the water](specs/004-real-water/spec.md), [the blocks](specs/005-rebuild-in-blocks/spec.md) and [the pull request map](specs/006-pull-request-map/spec.md). See also the [current status](docs/STATUS.md) and the [roadmap](docs/ROADMAP.md).

## Licence

[MIT](LICENSE) © 2026 Oleksandr Riasnyi. Use it, change it, build on it.

The work of others keeps its own licence. The fonts, Familjen Grotesk and Commit Mono, are under the SIL Open Font License, and the site lists everything it carries in [licenses.txt](https://xand0dev.github.io/diffhaven/licenses.txt). The templates, scripts and skills of Spec Kit in `.specify` and `.claude/skills` are © GitHub, Inc., under MIT as well.
