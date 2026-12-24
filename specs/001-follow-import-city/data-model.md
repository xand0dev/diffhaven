# Data model

Types are defined in [contracts/domain.md](contracts/domain.md) and implemented in `src/domain/`.

## Entities

| Entity | Identity | Rules |
|---|---|---|
| `RepoRef` | `demo:v1` or `owner/name`, case-insensitive | Built only by the address parser. Owner: 1–39 of `[A-Za-z0-9-]`; name: 1–100 of `[A-Za-z0-9._-]`, not `.` or `..` |
| `Snapshot` | demo version, or `commitSha` + `treeSha` | Immutable. `files` sorted by path with unique normalised paths. `complete=false` when GitHub truncated the tree |
| `FileRecord` | `path` | `mode` separates regular, executable, symlink and submodule. `blobSha` is `null` only in the demo |
| `CityLayout` | hash of all numbers and ids | Pure function of `Snapshot` and budget |
| `Parcel` | `f:<path>` or `g:<folder>` | Holds one file, or a group with its paths. `parcelByPath` covers every file |
| `StreetGraph` | node index | Connected. Edge kinds: `street`, `alley`, `bridge`, `door` |
| `ImportEdge` | file + source offset | Range is the written specifier. Resolution: `resolved`, `ambiguous`, `unresolved` with reason |
| `SourceDocument` | file identity | Either text with lines, tokens, imports and exports, or a refusal with a reason |
| `Place` | URL | Snapshot identity, optional path and line. History adds scroll and pose |

## Snapshot lifecycle

A snapshot is requested, then checked, then normalised, then published. Each request carries an epoch number. When a
newer request starts, the older one is aborted, and its result is dropped even if it still arrives. Loading a folder of
an incomplete snapshot produces a new `Snapshot` value and a new plan; the previous plan is disposed.

## Import resolution order

1. Resolve `.` and `..` from the importing file's folder. Leaving the root gives `outside-repository`.
2. The exact path, if it is a regular file.
3. A written `.js`, `.jsx`, `.mjs` or `.cjs` that is missing: its TypeScript counterparts.
4. The path plus a known extension.
5. The path as a folder plus `index` and a known extension.

The first step with any match decides. One match is `resolved`; several are `ambiguous`; none is `not-found`, or
`partial-tree` when the snapshot is incomplete. Bare specifiers are not links and are listed as external.

## Navigation states

The state diagram is in [plan.md](plan.md#navigation). `Place` changes only on `open`, `follow` (at departure), `overview`
and `popstate`. A line selection replaces the current entry.
