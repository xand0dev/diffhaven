# Status

**Live**: [xand0dev.github.io/diffhaven](https://xand0dev.github.io/diffhaven/), published from `main` by `.github/workflows/pages.yml`.

**Verified stage**: [the city](../specs/001-follow-import-city/tasks.md), [the boat](../specs/002-sail-the-harbour/tasks.md),
[the detail](../specs/003-detail-the-harbour/tasks.md) and [the water](../specs/004-real-water/tasks.md) are published.
Checked at the live address on 2026-12-25: all assets load, the demo makes no GitHub request, `sindresorhus/ky` takes three, and a link to
a file survives a reload. Last stable commit: `a2e8747`.

**Known limits**

- Frame times are measured on one laptop only (Apple M5 Pro, 1440×900 at 2×). While another program used the same GPU the demo took 10–17 ms a frame at the median, and some frames under way took two refreshes. The scene then steps down one tier and holds 11 ms.
- No physical phone has been tested. Phone screens are checked in an emulated viewport with touch.
- Sound was checked by its controls and in one browser, Chromium. Safari and Firefox have not been tried.

**Next step**: the owner decides about [a second theme](SECOND_SESSION.md);
other ideas are in the [roadmap](ROADMAP.md).

**To continue in a new session**: read this file, then `git status`, `npm run check` and `npm run e2e`.
