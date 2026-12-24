# Quickstart: prove that it works

```bash
nvm use            # or any Node >= 24.11
npm ci
npm run check      # lint, types, unit tests
npm run build
npm run preview    # production build at http://localhost:4173/diffhaven/
npx playwright install chromium
npm run e2e        # browser tests against the production build
```

## Scenarios

| # | Do | Expect |
|---|---|---|
| 1 | Block `api.github.com`, open the page, choose `Try the demo` | the harbour, then an invitation above `src/harbor/dispatch.ts` |
| 2 | Open it, choose `Follow import` | a courier with a light, the bridge, then `src/transit/ferry.ts` at `nextFerry` |
| 3 | Press Back | `dispatch.ts`, same line, scroll and view |
| 4 | `Copy link`, open it in a private window | the same file and line |
| 5 | Submit `xand0dev/VoidBar` | a city after three requests; Swift files are readable, with no import links |
| 6 | Submit `https://example.com/a/b` | an explanation beside the field and no request |
| 7 | Repeat 1–3 with the keyboard only, then with reduced motion, then at 390 px | the same places |
| 8 | Disable WebGL2 and repeat 1–3 | the text version with the same history |

Contracts: [domain](contracts/domain.md), [addresses](contracts/urls.md), [GitHub REST](contracts/github-rest.md),
[theme](contracts/theme.md).
