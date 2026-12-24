/** Shared language of the application. See specs/001-follow-import-city/contracts/domain.md. */

export type RepoRef =
  | { readonly kind: 'demo'; readonly version: 'v1' }
  | { readonly kind: 'github'; readonly owner: string; readonly name: string };

export type SnapshotId =
  | { readonly kind: 'demo'; readonly version: 'v1' }
  | { readonly kind: 'github'; readonly commitSha: string; readonly treeSha: string };

export type FileMode = 'regular' | 'executable' | 'symlink' | 'submodule';

export interface FileRecord {
  readonly path: string;
  /** `null` only in the bundled demo, which has no Git identity. */
  readonly blobSha: string | null;
  readonly mode: FileMode;
  readonly sizeBytes: number;
}

export interface FolderRecord {
  readonly path: string;
  readonly treeSha: string | null;
}

export interface LastCommit {
  readonly title: string;
  readonly paths: readonly string[];
  readonly partial: boolean;
}

export interface Snapshot {
  readonly ref: RepoRef;
  readonly id: SnapshotId;
  /** Sorted by path, unique. */
  readonly files: readonly FileRecord[];
  readonly folders: readonly FolderRecord[];
  /** `false` when GitHub cut the tree. */
  readonly complete: boolean;
  /** Folders whose contents may still be missing. An empty string is the root listing itself. */
  readonly pending: readonly string[];
  readonly lastCommit: LastCommit | null;
  /** An invitation to start somewhere, never a fact about the project. */
  readonly suggestedPath: string | null;
}

export type LoadStage = 'repository' | 'commit' | 'tree' | 'plan';

export interface SnapshotTarget {
  readonly ref: RepoRef;
  /** A full commit SHA pins the snapshot; `null` asks for the default branch. */
  readonly commitSha: string | null;
}

export type RefusalReason = 'too-large' | 'binary' | 'lfs' | 'symlink' | 'submodule' | 'encoding';

export type FileContent =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'refused'; readonly reason: RefusalReason };

export interface SnapshotSource {
  load(target: SnapshotTarget, signal: AbortSignal, onStage: (stage: LoadStage) => void): Promise<Snapshot>;
  readFile(snapshot: Snapshot, file: FileRecord, signal: AbortSignal): Promise<FileContent>;
  loadFolder(snapshot: Snapshot, folder: string, signal: AbortSignal): Promise<Snapshot>;
}

export type FileRole = 'source' | 'document' | 'test' | 'resource';

/** Lines are 1-based, columns are 0-based. */
export interface SourceRange {
  readonly line: number;
  readonly column: number;
  readonly endLine: number;
  readonly endColumn: number;
}

export type UnresolvedReason = 'not-found' | 'outside-repository' | 'partial-tree';

export type Resolution =
  | { readonly status: 'resolved'; readonly path: string }
  | { readonly status: 'ambiguous'; readonly candidates: readonly string[] }
  | { readonly status: 'unresolved'; readonly reason: UnresolvedReason };

export interface ImportEdge {
  readonly id: string;
  readonly specifier: string;
  /** Names as the target exports them: `default`, `*` or an identifier. */
  readonly names: readonly string[];
  readonly kind: 'import' | 'reexport';
  readonly range: SourceRange;
  readonly resolution: Resolution;
}

export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'comment'
  | 'number'
  | 'type'
  | 'call'
  | 'punctuation';

export interface Token {
  readonly text: string;
  readonly kind: TokenKind;
}

export interface SourceDocument {
  readonly path: string;
  readonly lines: readonly (readonly Token[])[];
  readonly imports: readonly ImportEdge[];
  /** Specifiers of packages and aliases. They are text, not streets. */
  readonly external: readonly string[];
  /** Export name to its 1-based line, only where one declaration carries the name. */
  readonly exports: ReadonlyMap<string, number>;
  /** Whether import travel is supported for this language, and whether the file could be read as syntax. */
  readonly travel: 'supported' | 'unsupported-language' | 'syntax-error';
}

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Rect {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
}

export type BuildingKind = 'tower' | 'library' | 'workshop' | 'warehouse' | 'group';

export interface Parcel {
  /** `f:<path>` for a file, `g:<folder>` for a group. */
  readonly id: string;
  readonly index: number;
  readonly island: number;
  readonly kind: BuildingKind;
  /** The address shown to people: a file path or a folder path. */
  readonly label: string;
  readonly paths: readonly string[];
  /** Centre of the building on the ground. */
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** 1 faces +z, -1 faces -z. */
  readonly facing: 1 | -1;
  /** Threshold of the entrance, at pavement level. */
  readonly door: Vec3;
  readonly doorNode: number;
  /** Stable number in [0, 1) derived from the address. */
  readonly seed: number;
  /** Window rhythm derived from the language, in [0, 1). */
  readonly rhythm: number;
}

export interface Block {
  readonly folder: string;
  readonly rect: Rect;
}

export interface Island {
  readonly index: number;
  readonly id: string;
  /** Folder path, or an empty string for the wharf that holds the root files. */
  readonly label: string;
  readonly rect: Rect;
  readonly blocks: readonly Block[];
  readonly parcels: readonly number[];
}

export interface Bridge {
  readonly from: number;
  readonly to: number;
  readonly axis: 'x' | 'z';
  readonly a: Vec3;
  readonly b: Vec3;
  readonly width: number;
}

export interface Pier {
  readonly island: number;
  readonly node: number;
  readonly position: Vec3;
  /** Direction from the street to the water. */
  readonly facing: { readonly x: number; readonly z: number };
}

export type EdgeKind = 'street' | 'alley' | 'bridge' | 'door';

export interface StreetEdge {
  readonly to: number;
  readonly length: number;
  readonly kind: EdgeKind;
}

export interface StreetGraph {
  readonly nodes: readonly Vec3[];
  readonly edges: readonly (readonly StreetEdge[])[];
}

export interface CityLayout {
  /** Digest of every number and identifier in the plan. */
  readonly hash: string;
  readonly seed: number;
  readonly islands: readonly Island[];
  /** The position in this list is the instance id in the scene. */
  readonly parcels: readonly Parcel[];
  readonly parcelByPath: ReadonlyMap<string, number>;
  readonly graph: StreetGraph;
  readonly bridges: readonly Bridge[];
  readonly piers: readonly Pier[];
  readonly bounds: Rect;
}
