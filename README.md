# Diffhaven

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/ride.webp">
  <source type="image/avif" srcset="docs/media/ride.avif">
  <img src="docs/media/ride.webp" alt="A motorboat passes a city at night. The city is rebuilt around it as a Sicilian town by day, and the boat goes on along a canal.">
</picture>

Diffhaven draws a public GitHub repository as a 3D city in the browser. A folder is an island, or several with canals between them if it is large. A file is a building, and larger files are taller. You can open any building and read its source, follow an import to the next file, or go there by boat.

It can also map a pull request. For JavaScript and TypeScript it finds the files that import something the pull request changed but are not part of it, and lists them with line numbers.

Open it at **[xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/)**, or start with the [demo project](https://xand0dev.github.io/diffhaven/#/demo/v1), which is bundled with the page. There is no install and no account. The [guide](https://xand0dev.github.io/diffhaven/guide/) explains it with pictures.

## Open a repository

Paste a GitHub link into the address field, or put the path after the `#`:

```
https://xand0dev.github.io/diffhaven/#/sveltejs/svelte
https://xand0dev.github.io/diffhaven/#/excalidraw/excalidraw/pull/13014
```

Some to try: [Express](https://xand0dev.github.io/diffhaven/#/expressjs/express) (about 200 files), [three.js](https://xand0dev.github.io/diffhaven/#/mrdoob/three.js) (6,000), [React](https://xand0dev.github.io/diffhaven/#/react/react) (7,000), [VS Code](https://xand0dev.github.io/diffhaven/#/microsoft/vscode) (22,000).

This bookmark opens the GitHub page you are on:

```js
javascript:location='https://xand0dev.github.io/diffhaven/#'+location.pathname
```

## Pull requests

[![excalidraw#13014 in Diffhaven: numbered changed files on the map, and a panel with the files that use a changed declaration](docs/media/pull-request.webp)](https://xand0dev.github.io/diffhaven/#/excalidraw/excalidraw/pull/13014)

[excalidraw#13014](https://github.com/excalidraw/excalidraw/pull/13014) changes 30 files. Other files import from those in 163 places, and in 15 of them the imported declaration itself was edited. The panel lists these 15 under "Look at these".

"Start the review" goes through the changed files in order, beginning with the ones that most other files depend on. "Copy as Markdown" gives you the list and the order to paste into a comment.

The comparison works on declarations and does not check types, so an entry in the list is a place to look at and may be fine. In a [trial on seven merged pull requests](specs/006-pull-request-map/tasks.md#trial-on-merged-pull-requests) it raised no false alarm about broken imports. How many real mistakes it would catch has not been measured.

## Getting around

![The demo city with labels: an island is a folder, glass and concrete buildings are source files, saw-tooth roofs are tests, colonnades are documentation, warehouses hold settings, data and images](docs/media/city-map.webp)

- `/` searches for a file, `Escape` goes back.
- "Take the boat" puts you at the helm: `W` `A` `S` `D` or the arrow keys, `Shift` for speed. Phones get a round pad.
- `P` or the camera button saves the view as a PNG without the interface.
- "Sicily" and "Blocks" at the top right rebuild the same city in another style. To link to one, put `?theme=sicily` or `?theme=blocks` before the `#`.
- "Copy link" keeps the commit, file and line.

People, boats, weather, lit windows, cranes and towers on squares are decoration. The Legend button on the page says which things stand for something in the repository.

## Limits

- Imports are only read in JavaScript and TypeScript, including `tsconfig` path aliases and packages of the same repository. Projects in other languages can still be opened, searched and read.
- Private repositories do not work. The page never asks for a token.
- GitHub allows 60 anonymous API requests an hour. Opening a repository or a pull request uses three.
- A pull request map reads up to 3,000 source files, which takes between one second and half a minute.
- A city has at most 1,200 buildings, 350 on a phone. The smallest files share one, and search still finds them.
- Files over 128 KB and binary files are linked to GitHub.
- It needs WebGL2 and is slow without a graphics card. Without WebGL2 you get the folders, search and source as text.
- Tested on one laptop, in Chromium, Firefox and WebKit (the engine of Safari), and on one phone, a Poco X8 Pro. If something is wrong elsewhere, please open an [issue](https://github.com/xand0dev/diffhaven/issues). If it is slow, open the page with `?stats` before the `#` and add the numbers it shows.

The page has no server and no tracking. It talks to `api.github.com` and `raw.githubusercontent.com`, and a content security policy blocks everything else.

## Development

Needs Node 24.11 or later.

```bash
npm ci
npm run dev        # http://localhost:5173/diffhaven/
npm run check      # lint, types, unit tests
npx playwright install chromium
npm run e2e        # browser tests against the production build
```

`src/code` reads imports and compares pull requests, `src/layout` turns the file tree into a city plan, `src/scene` draws it with Three.js, and `src/ui` is React. To add a language, start with [`facts.ts`](src/code/facts.ts) and [`resolve.ts`](src/code/resolve.ts). The [specs](specs) describe each feature, and [docs/STATUS.md](docs/STATUS.md) says what has been checked.

[CONTRIBUTING.md](CONTRIBUTING.md) says what a change needs.

A badge that links to the city of your own repository:

```md
[![Sail this repository](https://xand0dev.github.io/diffhaven/badge.svg)](https://xand0dev.github.io/diffhaven/#/OWNER/NAME)
```

The idea of showing software as a city is older than this project; see Richard Wettel's [CodeCity](https://wettel.github.io/codecity.html).

## License

[MIT](LICENSE) © 2026 Oleksandr Riasnyi. Fonts and libraries keep their own licenses, listed in [licenses.txt](https://xand0dev.github.io/diffhaven/licenses.txt). The Spec Kit files in `.specify` and `.claude/skills` are © GitHub, Inc., also MIT.
