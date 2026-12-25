<p align="center">
  <a href="https://xand0dev.github.io/diffhaven/">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/diffhaven.webp">
      <source type="image/avif" srcset="docs/media/diffhaven.avif">
      <img src="docs/media/diffhaven.webp" width="100%" alt="A film of less than half a minute. The camera rises from the water over the city of React, which turns into VS Code, three.js and Svelte. A boat passes under lit towers. The lights go down, and arcs of light join the files of a pull request. The camera stops at the door of transform.ts, a file that the pull request did not touch. Then the boat races along a quay at night, and behind a ring of pink squares it is noon in Sicily: ochre and rose houses, palms, turquoise water. It ends in the middle of React on a summer day, as the boat runs under a bridge towards the town below a volcano.">
    </picture>
  </a>
</p>

# Diffhaven

**Paste a pull request and see which files it may have forgotten.**

Diffhaven turns any public GitHub repository into a city by the sea. Folders are islands, files are buildings, imports are paths you can follow. Open a pull request, and light runs from every changed file to the files that use it. The ones that use what changed, but were left as they were, get a mark. You can walk in and read them, take the boat, or press one button and have the same city in Sicily at noon.

<p align="center">
  <a href="https://xand0dev.github.io/diffhaven/"><img src="docs/media/button-open.svg" height="44" alt="Open Diffhaven"></a>&nbsp;&nbsp;
  <a href="https://xand0dev.github.io/diffhaven/#/demo/v1?pull=1"><img src="docs/media/button-pull.svg" height="44" alt="Try a pull request"></a>&nbsp;&nbsp;
  <a href="https://xand0dev.github.io/diffhaven/#/demo/v1?sail=1"><img src="docs/media/button-boat.svg" height="44" alt="Take the boat"></a>&nbsp;&nbsp;
  <a href="https://xand0dev.github.io/diffhaven/?theme=sicily#/demo/v1?sail=1"><img src="docs/media/button-sicily.svg" height="44" alt="Sail to Sicily"></a>
</p>

It runs in the browser. There is nothing to install, no account and no tracking. Imports are read in JavaScript and TypeScript; a project in any language can be explored.

## Four questions it answers

<p align="center">
  <a href="https://xand0dev.github.io/diffhaven/#/demo/v1?pull=1"><img src="docs/media/ask-missed.webp" width="49%" alt="Which files did this pull request miss? They use what changed, and were left alone. Behind the words, arcs of light cross the city of Excalidraw."></a>
  <a href="https://xand0dev.github.io/diffhaven/#/demo/v1?pull=1&amp;file=src%2Ftransit%2Fholiday.ts"><img src="docs/media/ask-order.webp" width="49%" alt="In what order should I read it? Start with what the rest stands on. Behind the words, numbers from 1 to 5 stand on the changed buildings."></a>
  <a href="https://xand0dev.github.io/diffhaven/#/demo/v1?file=src%2Ftransit%2Fferry.ts&amp;view=users"><img src="docs/media/ask-users.webp" width="49%" alt="Who breaks if I change this file? 202 files import Excalidraw's types.ts. Behind the words, a fountain of light rises from one building and falls all over the city."></a>
  <a href="https://xand0dev.github.io/diffhaven/#/demo/v1?view=start"><img src="docs/media/ask-start.webp" width="49%" alt="Where do I start in this project? A first walk, with a reason for each stop. Behind the words, a figure walks along the quay and a line of light follows."></a>
</p>

Every answer has a link of its own, so you can send it to someone.

## Map a pull request

GitHub shows the files that a pull request touches. The map also shows what stands on them.

[![The map of excalidraw#13014: numbers stand on the changed files, question marks on files that use a changed declaration, and a panel names those files with their lines](docs/media/pull-request.webp)](https://xand0dev.github.io/diffhaven/#/excalidraw/excalidraw/pull/13014)

This is [excalidraw#13014](https://github.com/excalidraw/excalidraw/pull/13014). It changes 30 files, and 344 others import them. In 15 places outside the pull request the thing they import is now declared in another way. Somebody should look at those; the other 148 can wait. [Open this map](https://xand0dev.github.io/diffhaven/#/excalidraw/excalidraw/pull/13014).

1. Paste the link of a pull request into the address field, or write its path after the `#`:
   `https://xand0dev.github.io/diffhaven/#/OWNER/NAME/pull/123`
2. **Look at these** lists files outside the pull request. First come imports of something that is gone, then imports of something that is now declared in another way. Each opens at its line.
3. **Start the review** opens the changes one by one. What the most other files stand on comes first, tests come late, lock files last. **Sail the route** does the same by boat.
4. **Copy as Markdown** gives you the list for a comment.

![Changed lines of ferry.ts beside its open front, with the next stop of the review one press away](docs/media/review.webp)

Keep this as a bookmark, and it opens the repository or pull request you are looking at on GitHub:

```js
javascript:location='https://xand0dev.github.io/diffhaven/#'+location.pathname
```

<details>
<summary><b>What the copied list looks like</b></summary>

> **[Map of #24537](https://xand0dev.github.io/diffhaven/#/repo/vitejs/vite/86600e2f48cbf0a59fc41597516df44e7439271b?pull=24537)**: 5 changed files, 38 outside the change import them.
>
> Not in this pull request, but the declaration of what they import has changed:
> - `packages/vite/src/node/ssr/fetchModule.ts:12` imports `tryNodeResolve` from `packages/vite/src/node/plugins/resolve.ts`
> - `packages/vite/src/node/__tests__/plugins/resolve.spec.ts:9` imports `tryNodeResolve` from `packages/vite/src/node/plugins/resolve.ts`
>
> 54 more imports lead to changed code that may be used as before.
>
> Reading order:
> 1. `packages/vite/src/node/plugins/resolve.ts`, 478 files depend on it
> 2. `packages/vite/src/node/idResolver.ts`, 478 files depend on it
> 3. `packages/vite/src/node/plugins/index.ts`, 478 files depend on it
> 4. `packages/vite/src/node/nodeResolve.ts`, 478 files depend on it
> 5. `packages/vite/src/node/external.ts`, 478 files depend on it
>
> Read from the imports of 1733 of 1733 JavaScript and TypeScript files. A type checker knows more.

</details>

<details>
<summary><b>How it did on seven merged pull requests</b></summary>

All of these had passed their own checks, so a map that calls something broken here would be wrong.

| Pull request | Source files read | Imports of changed files from outside | Named by the map | Called broken |
|---|---|---|---|---|
| `vitejs/vite#24537` | 1,733 | 56 | 2 | 0 |
| `excalidraw/excalidraw#13014` | 843 | 163 | 15 | 0 |
| `excalidraw/excalidraw#13013` | 839 | 3 | 0 | 0 |
| `vuejs/core#16798` | 798 | 134 | 4 | 0 |
| `honojs/hono#5746` | 427 | 27 | 0 | 0 |
| `sindresorhus/ky#873` | 52 | 16 | 9 | 0 |
| `TanStack/query#12843` | 2,299 | 29 | 29, mostly examples and test fixtures | 0 |

This shows that the map does not cry wolf. It does not show how often the map finds a real mistake: nobody has measured that yet.

</details>

## Cities you may know

Nobody drew these skylines. They follow from the files, and the same commit always builds the same city. Press one to open it.

<p align="center">
  <a href="https://xand0dev.github.io/diffhaven/#/repo/react/react/599f5cd016e136d27f191af4312be13d20284397"><img src="docs/media/city-react.webp" width="49%" alt="React as a city: 7,353 files, more tests than source"></a>
  <a href="https://xand0dev.github.io/diffhaven/#/repo/microsoft/vscode/f5b2b95fc58245ca7c5f0b3f99eca15ae33e18fe"><img src="docs/media/city-vscode.webp" width="49%" alt="VS Code as a city: 21,765 files, more than half are source"></a>
  <a href="https://xand0dev.github.io/diffhaven/#/repo/sveltejs/svelte/2185d00b751f361ddbd42311bad75888785100e1"><img src="docs/media/city-svelte.webp" width="49%" alt="Svelte as a city: 10,870 files, nine in ten are tests, so it is all saw-tooth roofs"></a>
  <a href="https://xand0dev.github.io/diffhaven/#/repo/mrdoob/three.js/0fe7e6bb91025073059da5e532e569a2e0f377a0"><img src="docs/media/city-three.webp" width="49%" alt="three.js as a city: 6,065 files, the sheds are images and data"></a>
  <a href="https://xand0dev.github.io/diffhaven/#/repo/nodejs/node/da77de94bdbc8a194cd7099b174af6d15cab2691"><img src="docs/media/city-node.webp" width="49%" alt="Node.js as a city: 58,225 files, 45% of them are V8"></a>
  <a href="https://xand0dev.github.io/diffhaven/#/repo/expressjs/express/43fca52d28a422c8be48fd489cbd4f2d6152bab6"><img src="docs/media/city-express.webp" width="49%" alt="Express as a town: 216 files, 96 of them are tests"></a>
</p>

Yours is at `https://xand0dev.github.io/diffhaven/#/OWNER/NAME`.

## Put your city in your readme

[![Sail this repository](public/badge.svg)](https://xand0dev.github.io/diffhaven/#/xand0dev/diffhaven)

```md
[![Sail this repository](https://xand0dev.github.io/diffhaven/badge.svg)](https://xand0dev.github.io/diffhaven/#/OWNER/NAME)
```

It is a still picture with no numbers in it. In the description of a pull request, use the path of that pull request instead, and reviewers can open its map from there.

## Take the boat

<p align="center">
  <img src="docs/media/harbour.webp" width="49%" alt="A mahogany runabout lies at the pier of dispatch.ts; behind it stand buildings with lit rooms and file names on their walls">
  <img src="docs/media/under-way.webp" width="49%" alt="At sunrise the runabout comes out from under a bridge between floating lanterns, on its way to lighthouse.ts">
</p>

1. Open the site and choose **Take the boat** over the runabout at the quay. The demo is a small port project bundled with the page, so it needs no GitHub requests.
2. Choose a file. Lights mark the way on the water and the boat follows them.
3. Take the helm whenever you like: `W` `A` `S` `D` or the arrow keys, `Shift` to rush, drag to look around. On a phone, use the round pad.
4. At the pier, choose **Read** to open the source.

The buttons at the top right change the hour and the weather, and switch on the sound: water, wind, the motor, and a slow tune. The page makes all of it itself.

## Rebuild the city

[![One pier, cut in three. At the left it is night in the harbour, in the middle noon in Sicily, and at the right the houses are stacks of black cubes. The boat lies across the cut: one half is mahogany, the other half is cubes](docs/media/three-looks.webp)](https://xand0dev.github.io/diffhaven/?theme=sicily#/demo/v1?file=src%2Fharbor%2Fdispatch.ts&sail=1)

One pier, three looks. Press **Sicily** or **Blocks** at the top right, and a ring runs from your boat to the horizon in seven seconds while you keep sailing. In front of it stands the old city, behind it the new one. Every building, bridge and door stays where it was.

[![The runabout under way between quays in full sun: ochre and rose houses with green shutters, bell towers, umbrella pines, clear turquoise water](docs/media/sicily-noon.webp)](https://xand0dev.github.io/diffhaven/?theme=sicily#/repo/react/react/599f5cd016e136d27f191af4312be13d20284397?sail=1)

This is React, by day. Sicily has lime wash and limestone, bougainvillea on the open house, laundry between the balconies, a sea that shows its bottom, and a volcano that smokes. Blocks has black steel, red agents and falling digits.

<p align="center">
  <img src="docs/media/sicily-ring.webp" width="49%" alt="Half of the change: a sunny quay with palms stands under a night sky with northern light, and a ring of pink squares crosses the sky above the boat">
  <img src="docs/media/sicily-gold.webp" width="49%" alt="The golden hour: the runabout heads for the low sun, its light lies on the water, and the first windows are lit">
  <img src="docs/media/sicily-shower.webp" width="49%" alt="A sun shower: a double rainbow stands over the pastel town while the boat sails in">
  <img src="docs/media/blocks.webp" width="49%" alt="React in blocks: black stacks with digits on their walls, red figures rain from the sky, and the boat of cubes throws up more cubes">
</p>

Each look has its own hours, its own sound and its own words in the legend. Add `?theme=sicily` or `?theme=blocks` before the `#` of any link, and it opens that way.

## Follow an import

<p align="center">
  <img src="docs/media/inspect.webp" width="49%" alt="The front of dispatch.ts is open beside its source; the seam of light becomes the rule along the line numbers">
  <img src="docs/media/follow-import.webp" width="49%" alt="A figure with a lantern crosses a bridge at night; a line of light behind it marks the way to src/transit/ferry.ts, and a lighthouse sweeps the harbour">
</p>

1. Choose **Try the demo** and open the marked building, `src/harbor/dispatch.ts`.
2. On line 4, choose **Follow import**. A courier carries the light to `src/transit/ferry.ts`, and the file opens at `nextFerry`.
3. Choose **See the route**, then **Back** twice. You are at the same line with the same view.

`/` finds a file and `Escape` goes back. A copied link opens the same commit, file and line.

## How to read the city

![The demo city with names on its parts: an island is a folder, a building of glass and concrete is a source file and taller means larger, a saw-tooth roof is a test, a colonnade is documentation, a warehouse holds settings, data and images](docs/media/city-map.webp)

<details>
<summary><b>Everything the city shows, in all three looks</b></summary>

| In the harbour | In Sicily | In blocks | In the repository |
|---|---|---|---|
| Island | Island | Island | Folder. Files at the top level stand on the wharf |
| Glass and concrete building | House with a tiled roof | Stack with a broken top | Source file |
| Colonnade | Arcade with a red dome | Steps on all sides | Documentation |
| Saw-tooth roof | Boat sheds | Top like a comb | Tests |
| Warehouse | White cube with a blue door | Plain block | Settings, data, images |
| Terrace with many doors | Row of narrow houses | Row of small stacks | Many small files of one folder |
| Height | Height | Height | File size, on a logarithmic scale |
| Light on the roof | Flag on the roof | Red top | Changed in the last commit |
| Name on the wall | Name on the wall | Name on the wall | The file, or the folder of a row |
| Thread of light | Carpet of petals | Line of red cubes | The import you followed |
| Marked water | Paper lanterns on the water | Marked water | Your course to the file you chose |
| Column of light | Column of light | Column of light | A file of the pull request, or of the answer. In pieces: a new file. Beating: it imports something that is gone |
| Arc | Arc | Arc | An import, from the file to its user |
| Dark windows | Faded walls | Black steel | Not part of the answer |
| People, boats, waves, lit rooms, weather, northern light | People, boats, trees, flowers, laundry, market stalls, lamps, waves, weather, the volcano and its smoke | Walking cubes, digits, waves, weather | Nothing. They are scenery |

</details>

## How it works

```mermaid
flowchart LR
  link["Link to a repository<br/>or a pull request"] --> api["GitHub API<br/>three requests"]
  api --> tree["Commit, file tree,<br/>changed files"]
  tree --> plan["Plan of the city<br/>islands, bridges, piers"]
  tree --> raw["Source files,<br/>read without the API"]
  raw --> babel["Babel in a worker<br/>imports and declarations"]
  babel --> uses["Who uses what"]
  uses --> answers["What was missed<br/>What to read first<br/>Who breaks"]
  plan --> city["The city"]
  answers --> city
  answers --> list["Markdown<br/>for a comment"]
```

There is no server. Three.js draws the scene, React draws the interface, and nothing you see or hear is a downloaded model, texture or recording. Some parts that may be worth reading:

| File | What it does |
|---|---|
| [`impact.ts`](src/code/impact.ts) | Compares two versions of a file and says which of its users should be looked at |
| [`guide.ts`](src/code/guide.ts) | Plans a short walk through a project you do not know |
| [`archipelago.ts`](src/layout/archipelago.ts) | Turns folders into islands that are always joined by bridges |
| [`ocean.ts`](src/scene/themes/harbour/ocean.ts), [`fourier.ts`](src/scene/themes/harbour/fourier.ts) | Waves from a wind spectrum, by a Fourier transform on the graphics card |
| [`wake.ts`](src/scene/themes/harbour/wake.ts) | The wake: every wave of the boat runs at the pace that deep water gives to its length |
| [`facade.ts`](src/scene/themes/harbour/facade.ts) | Rooms behind the windows without a single polygon |
| [`sea.ts`](src/scene/themes/sicily/sea.ts), [`caustics.ts`](src/scene/themes/sicily/caustics.ts) | A sea with a bottom: light is lost on the way down and back, and the same waves focus it into the net that plays on the sand |
| [`shadows.ts`](src/scene/themes/sicily/shadows.ts) | Shadows of the sun, drawn again only when the sun or the visitor has moved |
| [`front.ts`](src/scene/front.ts) | The ring that replaces one city by another while both are running |
| [`quality.ts`](src/scene/quality.ts) | What a slow device gives up first, so that motion stays smooth |
| [`voice.ts`](src/sound/voice.ts), [`siciliana.ts`](src/sound/siciliana.ts) | The sound: water, wind, rain and a motor; for the South cicadas, gulls, bells and a tune for mandolin |

The project was planned with [Spec Kit](https://github.com/github/spec-kit) in seven steps: [the city](specs/001-follow-import-city/spec.md), [the boat](specs/002-sail-the-harbour/spec.md), [the detail](specs/003-detail-the-harbour/spec.md), [the water](specs/004-real-water/spec.md), [the blocks](specs/005-rebuild-in-blocks/spec.md), [the pull request map](specs/006-pull-request-map/spec.md) and [Sicily](specs/008-sicily-by-day/spec.md). See also the [current status](docs/STATUS.md) and the [roadmap](docs/ROADMAP.md).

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

## Questions

**Does it open private repositories?** No. It reads what everybody can read, and it never asks for a token.

**My project is not in JavaScript. What is there for me?** The city, the boat, search, the source and the changed files of a pull request. Who uses what is missing until somebody teaches it to read imports in your language.

**It named a file that is fine, or it missed one.** Both happen, because it compares declarations and does not know types. [Open an issue](https://github.com/xand0dev/diffhaven/issues/new) with the link of the map. That is the most useful thing you can send.

**Is this like CodeCity?** The picture of software as a city is older than this project. Richard Wettel's [CodeCity](https://wettel.github.io/codecity.html) drew classes as buildings and packages as districts in 2008, to show metrics. Diffhaven starts from a pull request instead, follows imports, opens from a link, and lets you go in and read.

## Run it locally

You need Node 24.11 or later.

```bash
npm ci
npm run dev        # http://localhost:5173/diffhaven/
npm run check      # lint, types, unit tests
npx playwright install chromium
npm run e2e        # browser tests against the production build
```

## Contribute

- **A pull request that the map got wrong, or right.** Send its link in [an issue](https://github.com/xand0dev/diffhaven/issues/new).
- **Imports of another language**, Python and Go first. [`facts.ts`](src/code/facts.ts) says what a file imports and declares, and [`resolve.ts`](src/code/resolve.ts) finds the file that is meant. The city itself does not know any language.
- **A device it runs badly on.** Say which one, and what you saw.

Before you change the code, read the [constitution](.specify/memory/constitution.md). Its first rule: the city never lies. Whatever looks like a fact has to be one, and everything else is listed as scenery.

## Licence

[MIT](LICENSE) © 2026 Oleksandr Riasnyi. Use it, change it, build on it.

The work of others keeps its own licence. The fonts, Familjen Grotesk and Commit Mono, are under the SIL Open Font License, and the site lists everything it carries in [licenses.txt](https://xand0dev.github.io/diffhaven/licenses.txt). The templates, scripts and skills of Spec Kit in `.specify` and `.claude/skills` are © GitHub, Inc., under MIT as well. The names of the projects in the pictures belong to their owners; Diffhaven only reads their public files and is not connected to them.
