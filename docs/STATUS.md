# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Checked at the live address**: [the city](../specs/001-follow-import-city/tasks.md), [the boat](../specs/002-sail-the-harbour/tasks.md),
[the detail](../specs/003-detail-the-harbour/tasks.md), [the water](../specs/004-real-water/tasks.md),
[the blocks](../specs/005-rebuild-in-blocks/tasks.md), [the pull request map](../specs/006-pull-request-map/tasks.md), and the readme
with its film, badge and licence. On 2026-12-25, for commit `47a47f8`: all assets load, the demo makes no GitHub request, a repository
or a pull request takes three, three real pull requests are answered in 3 to 19 s, and a link to a file survives a reload.

**Newer than that**: [Sicily](../specs/008-sicily-by-day/tasks.md), a third look, by day, with hours, sound and a light interface of
its own. 232 unit tests and 52 browser tests pass on this laptop.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1440×900 at 2×, no frame limit): 5 to 9 ms at the median in the harbour, 6 to 14 ms in Sicily. Single frames of up to 33 ms still occur in Sicily. A slower machine steps down in quality first.
- Without a graphics card Sicily is slow: 6 to 9 frames a second on this laptop, about one on the hosted runner.
- No physical phone has been tested. Phone screens are checked in an emulated viewport with touch.
- A change of look holds the picture once while the new city is built: up to 0.2 s in the demo and 0.27 s for a project of 3,000 files, on the same laptop.
- Sound was checked by its controls and in one browser, Chromium. Safari and Firefox have not been tried.
- The map has been tried on finished pull requests only. How often it finds a real mistake is not known.
- The bookmark in the readme was tried as a script on a page of GitHub in Chromium, not as a bookmark in other browsers.

**Next step**: look at Sicily at the live address and write the result here. Then the first item of the [roadmap](ROADMAP.md), a link to the map under every pull request.

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
