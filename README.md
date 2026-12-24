# Diffhaven

**Walk through your code.** Paste a public GitHub repository and it becomes a harbour city before sunrise. Every folder is an island and every file is a building. Open a door to read the real source, then follow an import on foot, over the bridges, to the file it names.

**[xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/)**

![A courier with a lantern walks along a wet quay towards src/transit/ferry.ts, leaving a thread of light](docs/media/follow-import.webp)

## The first walk

1. Open the site and choose **Try the demo**. It is a small port project bundled with the page, so it needs no GitHub requests.
2. Open the marked building, `src/harbor/dispatch.ts`.
3. On line 4, choose **Follow import**. A courier carries the light to `src/transit/ferry.ts`, and the file opens at `nextFerry`.
4. Choose **See the route**, then **Back** twice. You are at the same line with the same view.

Drag to turn, scroll to zoom, `/` to find a file, `Escape` to go back. A copied link opens the same commit, file and line.

![The façade of dispatch.ts is open beside its source; the seam of light becomes the rule along the line numbers](docs/media/inspect.webp)

## What the city shows

| In the city | In the repository |
|---|---|
| Island | Folder. Files at the top level stand on the wharf |
| Glass and concrete building | Source file |
| Colonnade | Documentation |
| Saw-tooth roof | Tests |
| Warehouse | Settings, data, images |
| Terrace with many doors | Many small files of one folder |
| Height | File size, on a logarithmic scale |
| Light on the roof | Changed in the last commit |
| Thread of light | The import you followed |
| People, boats and lit windows | Nothing. They are a simulation |

The same commit always builds the same city.

## Limits

- Imports can be followed in JavaScript and TypeScript, and only relative ones (`./` and `../`). Path aliases and packages are shown as text. Other languages can be read but not travelled.
- GitHub allows 60 anonymous requests an hour from one address. A new repository takes three, and each opened file takes one. Answers for a fixed commit are cached in your browser.
- Files over 128 KB, binary files and Git LFS pointers are not shown; the page links to GitHub instead.
- A city has at most 1,200 separate buildings, or 350 on a phone. The smallest files share buildings, and search finds all of them.
- GitHub shortens very large trees. The page says so and loads the missing folders on request.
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

Three.js draws the scene, React draws the interface, and Babel reads the imports in the browser. The project was planned with [Spec Kit](https://github.com/github/spec-kit): see the [specification](specs/001-follow-import-city/spec.md), [plan](specs/001-follow-import-city/plan.md), [tasks](specs/001-follow-import-city/tasks.md), [current status](docs/STATUS.md) and [roadmap](docs/ROADMAP.md).

No licence has been chosen yet, so the usual copyright rules apply.
