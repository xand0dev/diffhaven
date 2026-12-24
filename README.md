# Diffhaven

**Walk through your code.** Paste a public GitHub repository and it becomes a harbour city at night. Every folder is an island, every file is a building with its name on the wall. Take a boat between the islands, moor, open a door and read the real source. Then follow an import, on foot or over the water, to the file it names.

**[xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/)**

![A mahogany runabout lies at the pier of dispatch.ts; behind it stand buildings with lit rooms and file names on their walls](docs/media/harbour.webp)

## Take the boat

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
| People, boats, waves, lit rooms, weather, northern light | Walking cubes, digits, waves, weather | Nothing. They are scenery |

The same commit always builds the same city.

## Limits

- Imports can be followed in JavaScript and TypeScript, and only relative ones (`./` and `../`). Path aliases and packages are shown as text. Other languages can be read but not travelled.
- GitHub allows 60 anonymous requests an hour from one address. A new repository takes three, and each opened file takes one. Answers for a fixed commit are cached in your browser.
- Files over 128 KB, binary files and Git LFS pointers are not shown; the page links to GitHub instead.
- A city has at most 1,200 separate buildings, or 350 on a phone. The smallest files share buildings, and search finds all of them.
- GitHub shortens very large trees. The page says so and loads the missing folders on request.
- The scene wants a GPU. On a slow device it gives up reflections, waves and small objects before it gives up smooth motion.
- Without WebGL2 the page offers folders, search, reading and import links as text.

## Privacy

There is no server, account, tracking or cookie. The page contacts only its own site and `api.github.com`, and a content security policy enforces that. Repository text is never run or treated as markup. A link you copy contains the repository, commit, path and line, but no source.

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

The project was planned with [Spec Kit](https://github.com/github/spec-kit) in five steps: [the city](specs/001-follow-import-city/spec.md), [the boat](specs/002-sail-the-harbour/spec.md), [the detail](specs/003-detail-the-harbour/spec.md), [the water](specs/004-real-water/spec.md) and [the blocks](specs/005-rebuild-in-blocks/spec.md). See also the [current status](docs/STATUS.md) and the [roadmap](docs/ROADMAP.md).

No licence has been chosen yet, so the usual copyright rules apply.
