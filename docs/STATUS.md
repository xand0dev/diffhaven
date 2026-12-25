# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Version**: 1.0.0, 2026-12-25. The project is frozen: mistakes are repaired, nothing new is planned. What each feature does and
how it was checked is in [specs](../specs); the last one is the [release](../specs/013-release/tasks.md).

**Checks**: 276 unit tests and 55 browser tests pass in Chromium on this laptop. The same browser tests were run in WebKit and
Firefox; the few that fail there use things that only Chromium's test driver has, see the release.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1728×1000 at 2×, no frame limit): 5 to 9 ms at the median in the harbour, 8 to 15 ms in Sicily. A slower machine gets fewer pixels first; see [any frame](../specs/010-any-frame/plan.md).
- Without a graphics card Sicily is slow: 6 to 9 frames a second on this laptop, about one on the hosted runner.
- One phone has been tried, a Poco X8 Pro. It runs at a steady 60 frames a second or more, as its owner reports. No iPhone has been tried.
- The first change to a look stops the picture for up to 0.4 s in a project of 3,000 files, on the same laptop with a game running. Before it was 3.2 s; see [the table](../specs/011-districts/tasks.md#change-of-look-before-and-after).
- No weak laptop has been tested. Such a machine starts with fewer pixels, guessed from the name of its graphics card.
- Safari itself has not been tried, only its engine as Playwright builds it. Sound was checked by its controls and in Chromium.
- The map has been tried on finished pull requests only. How often it finds a real mistake is not known.
- The bookmark in the readme was tried as a script on a page of GitHub in Chromium, not as a bookmark in other browsers.

**If work goes on**: the first item of the [roadmap](ROADMAP.md) is a link to the map under every pull request.

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
