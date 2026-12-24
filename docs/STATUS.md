# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Verified stage**: [the city](../specs/001-follow-import-city/tasks.md) and [the boat](../specs/002-sail-the-harbour/tasks.md) are published.
[The detail](../specs/003-detail-the-harbour/tasks.md) and [the water](../specs/004-real-water/tasks.md) pass locally (174 unit tests, 30 browser tests in CI mode) and are under review.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1440×900 at 2×). While another program used the same GPU the demo took 10–17 ms a frame at the median, and some frames under way took two refreshes. The scene then steps down one tier and holds 11 ms.
- No physical phone has been tested. Phone screens are checked in an emulated viewport with touch.
- Sound was checked by its controls and in one browser, Chromium. Safari and Firefox have not been tried.

**Next step**: publish the detail and the water and check the live address. Then the owner decides about [a second theme](SECOND_SESSION.md);
other ideas are in the [roadmap](ROADMAP.md).

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
