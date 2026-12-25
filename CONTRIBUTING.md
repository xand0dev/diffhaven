# Contributing

Bug reports are the most useful, above all from browsers and devices that are not in the [readme](README.md#limits). Please use the [form](https://github.com/xand0dev/diffhaven/issues/new/choose).

Before a larger change, open an issue first. Version 1.0 is meant to stay as it is for a while, so fixes are more likely to be merged than features. What was considered is in the [roadmap](docs/ROADMAP.md).

A pull request should pass these:

```bash
npm run check
npx playwright install chromium
npm run e2e
```

The rules of the code are in the [constitution](.specify/memory/constitution.md). Three of them matter most:

- Nothing in the city may suggest activity or facts that the repository does not have. Decoration is called decoration in the legend.
- The browser never holds a GitHub token, and opening a repository takes at most three API requests.
- When the picture is slow, quality goes down before smoothness.
