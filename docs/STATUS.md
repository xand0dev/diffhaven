# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Checked at the live address**: [the city](../specs/001-follow-import-city/tasks.md), [the boat](../specs/002-sail-the-harbour/tasks.md),
[the detail](../specs/003-detail-the-harbour/tasks.md), [the water](../specs/004-real-water/tasks.md),
[the blocks](../specs/005-rebuild-in-blocks/tasks.md), [the pull request map](../specs/006-pull-request-map/tasks.md) and
[Sicily](../specs/008-sicily-by-day/tasks.md). On 2026-12-25, for commit `fe583c9`: the page changes between its three looks, a link
opens in Sicily, the demo makes no GitHub request, and a repository or a pull request takes three. 232 unit tests and 52 browser
tests pass on this laptop.

**In `main`, built after that check**: [any frame](../specs/010-any-frame/tasks.md), the camera aboard, photos and smooth steps of quality; and
[districts](../specs/011-districts/tasks.md), quarters of different character, a change of look without long stops, and new water; and
[phones](../specs/012-phones/tasks.md), half as many passes in a frame. 276 unit tests
and 53 browser tests pass on this laptop.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1728×1000 at 2×, no frame limit): 5 to 9 ms at the median in the harbour, 8 to 15 ms in Sicily. A slower machine gets fewer pixels first; see [any frame](../specs/010-any-frame/plan.md).
- Without a graphics card Sicily is slow: 6 to 9 frames a second on this laptop, about one on the hosted runner.
- One phone has been tried, a Poco X8 Pro, and it stuttered. The [repair](../specs/012-phones/plan.md) has been checked in an emulated viewport only; its numbers from the phone are still missing.
- The first change to a look stops the picture for up to 0.4 s in a project of 3,000 files, on the same laptop with a game running. Before it was 3.2 s; see [the table](../specs/011-districts/tasks.md#change-of-look-before-and-after).
- No weak laptop has been tested. Such a machine starts with fewer pixels, guessed from the name of its graphics card.
- Sound was checked by its controls and in one browser, Chromium. Safari and Firefox have not been tried.
- The map has been tried on finished pull requests only. How often it finds a real mistake is not known.
- The bookmark in the readme was tried as a script on a page of GitHub in Chromium, not as a bookmark in other browsers.

**Next step**: the first item of the [roadmap](ROADMAP.md), a link to the map under every pull request.

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
