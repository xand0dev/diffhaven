# Contract: domain types

Owner: the coordinator. Everything outside `src/domain` consumes these types and does not redefine them.

```ts
type RepoRef =
  | { kind: 'demo'; version: 'v1' }
  | { kind: 'github'; owner: string; name: string };

type SnapshotId =
  | { kind: 'demo'; version: 'v1' }
  | { kind: 'github'; commitSha: string; treeSha: string };

type FileMode = 'regular' | 'executable' | 'symlink' | 'submodule';

interface FileRecord { path: string; blobSha: string | null; mode: FileMode; sizeBytes: number }

interface Snapshot {
  ref: RepoRef;
  id: SnapshotId;
  files: readonly FileRecord[];          // sorted by path, unique
  folders: readonly FolderRecord[];      // for loading partial trees
  complete: boolean;
  pending: readonly string[];            // folders that may be incomplete; '' is the root listing
  lastCommit: { title: string; paths: readonly string[]; partial: boolean } | null;
  change: Change | null;                 // the pull request whose head this is (since 006)
  suggestedPath: string | null;          // an invitation, never a fact
}

interface SnapshotSource {
  load(target: SnapshotTarget, signal: AbortSignal, onStage: (s: LoadStage) => void): Promise<Snapshot>;
  skim(snapshot: Snapshot, file: FileRecord, signal: AbortSignal): Promise<FileContent>; // never the API
  readFile(snapshot: Snapshot, file: FileRecord, signal: AbortSignal): Promise<FileContent>;
  loadFolder(snapshot: Snapshot, folder: string, signal: AbortSignal): Promise<Snapshot>;
}

type FileContent =
  | { kind: 'text'; text: string }
  | { kind: 'refused'; reason: 'too-large' | 'binary' | 'lfs' | 'symlink' | 'submodule' | 'encoding' };

interface CityLayout {
  hash: string;
  islands: readonly Island[];
  parcels: readonly Parcel[];            // index === instance id
  parcelByPath: ReadonlyMap<string, number>;
  graph: StreetGraph;
  bridges: readonly Bridge[];
  piers: readonly Pier[];
  landmarks: readonly Landmark[];        // on squares; stand for no file (since 011)
  bounds: Rect;
}

interface ImportEdge {
  id: string;
  specifier: string;
  names: readonly string[];              // imported names as exported by the target
  kind: 'import' | 'reexport';
  range: { line: number; column: number; endLine: number; endColumn: number }; // 1-based lines, 0-based columns
  resolution:
    | { status: 'resolved'; path: string }
    | { status: 'ambiguous'; candidates: readonly string[] }
    | { status: 'unresolved'; reason: 'not-found' | 'outside-repository' | 'partial-tree' };
}
```

Since 011 an `Island` is a quarter: it has a `district`, a `character`, a colour family `tone`, `squares`, the level part `land`
inside `rect`, and the index of the island whose `pier` serves it. The character follows from the kinds of its files.

`SourceDocument.external` lists the specifiers of packages as plain text; they are not `ImportEdge`s.

Errors cross module borders only as `SourceError` with `kind`: `not-found`, `empty`, `rate-limited` (with `resetAt`),
`refused`, `network`, `no-pull`, `snapshot-gone`, `malformed`. An aborted read rejects with the platform `AbortError`.

Facts of files and the graph of imports are in `src/domain/graph.ts`.

World units are metres. `x` and `z` lie on the ground, `y` is up, water is `y = 0`.
