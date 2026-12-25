# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Verified stage**: [the city](../specs/001-follow-import-city/tasks.md), [the boat](../specs/002-sail-the-harbour/tasks.md),
[the detail](../specs/003-detail-the-harbour/tasks.md), [the water](../specs/004-real-water/tasks.md) and
[the blocks](../specs/005-rebuild-in-blocks/tasks.md) are published.
Checked at the live address on 2026-12-25: all assets load, the demo makes no GitHub request, `sindresorhus/ky` takes three, and a link to
a file survives a reload. Last stable commit: `469bf53`.

**In review**: [the pull request map](../specs/006-pull-request-map/tasks.md): what a pull request changes, who depends on it, what it
may have forgotten, who uses a file, where to start. 219 unit tests and 45 browser tests pass on this laptop, on a GPU and on
a software renderer. Tried on [seven merged pull requests](../specs/006-pull-request-map/tasks.md#trial-on-merged-pull-requests) of large projects.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1440×900 at 2×). While another program used the same GPU the demo took 10–17 ms a frame at the median, and some frames under way took two refreshes. The scene then steps down one tier and holds 11 ms.
- No physical phone has been tested. Phone screens are checked in an emulated viewport with touch.
- A change of look has one long frame while the new city is built: up to 0.3 s for a project of 3,000 files.
- Sound was checked by its controls and in one browser, Chromium. Safari and Firefox have not been tried.
- The map has been tried on finished pull requests only. How often it finds a real mistake is not known.
- The bookmark in the readme was tried as a script on a page of GitHub in Chromium, not as a bookmark in other browsers.

**Next step**: publish the pull request map; the owner decides about [a third theme](SECOND_SESSION.md);
other ideas are in the [roadmap](ROADMAP.md).

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
