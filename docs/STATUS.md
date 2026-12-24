# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Verified stage**: [the city](../specs/001-follow-import-city/tasks.md), [the boat](../specs/002-sail-the-harbour/tasks.md),
[the detail](../specs/003-detail-the-harbour/tasks.md) and [the water](../specs/004-real-water/tasks.md) are published.
Checked at the live address on 2026-12-25: all assets load, the demo makes no GitHub request, `sindresorhus/ky` takes three, and a link to
a file survives a reload. Last stable commit: `1094e37`.

**In review**: [the second look](../specs/005-rebuild-in-blocks/tasks.md), a button that rebuilds the whole city in blocks
while one sails. 181 unit tests and 34 browser tests pass on this laptop, on a GPU and on a software renderer.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1440×900 at 2×). While another program used the same GPU the demo took 10–17 ms a frame at the median, and some frames under way took two refreshes. The scene then steps down one tier and holds 11 ms.
- No physical phone has been tested. Phone screens are checked in an emulated viewport with touch.
- A change of look has one long frame while the new city is built: up to 0.3 s for a project of 3,000 files.
- Sound was checked by its controls and in one browser, Chromium. Safari and Firefox have not been tried.

**Next step**: publish the second look; the owner decides about [a third theme](SECOND_SESSION.md);
other ideas are in the [roadmap](ROADMAP.md).

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
