import { baseName, comparePaths } from '../domain/paths.ts';
import { canTravelFrom, isRegular, roleOf } from '../domain/roles.ts';
import type { Change, FileMode, FileRecord, FolderRecord, LastCommit, RepoRef, Snapshot, SnapshotId } from '../domain/types.ts';

/** One entry of a Git tree as GitHub reports it. The demo build produces the same shape. */
export interface TreeEntry {
  readonly path: string;
  readonly mode: string;
  readonly type: string;
  readonly sha: string | null;
  readonly size?: number;
}

const MODES: Readonly<Record<string, FileMode>> = {
  '100644': 'regular',
  '100755': 'executable',
  '120000': 'symlink',
  '160000': 'submodule',
};

export interface SnapshotInput {
  readonly ref: RepoRef;
  readonly id: SnapshotId;
  readonly entries: readonly TreeEntry[];
  /** Folders whose contents may be missing. Left out when the tree is whole. */
  readonly pending?: readonly string[];
  readonly lastCommit: LastCommit | null;
  readonly suggestedPath?: string | null;
  readonly change?: Change | null;
}

/** The single way to make a snapshot, for GitHub and for the demo alike. */
export function normalizeSnapshot(input: SnapshotInput): Snapshot {
  const files = new Map<string, FileRecord>();
  const folders = new Map<string, FolderRecord>();
  for (const entry of input.entries) {
    if (entry.path === '') continue;
    if (entry.type === 'tree') {
      folders.set(entry.path, { path: entry.path, treeSha: entry.sha });
      continue;
    }
    files.set(entry.path, {
      path: entry.path,
      blobSha: entry.sha,
      mode: MODES[entry.mode] ?? 'regular',
      sizeBytes: Math.max(0, Math.trunc(entry.size ?? 0)),
    });
  }
  const sorted = [...files.values()].sort((a, b) => comparePaths(a.path, b.path));
  return {
    ref: input.ref,
    id: input.id,
    files: sorted,
    folders: [...folders.values()].sort((a, b) => comparePaths(a.path, b.path)),
    complete: (input.pending ?? []).length === 0,
    pending: input.pending ?? [],
    lastCommit: input.lastCommit,
    change: input.change ?? null,
    suggestedPath:
      input.suggestedPath && files.has(input.suggestedPath) ? input.suggestedPath : suggestStart(sorted),
  };
}

const ENTRY_NAME = /^(main|index|app|server|cli|mod|lib|__main__)\.(?!html?$|s?css$)[a-z]+$|^\w+App\.swift$/i;

const SIDE_ROADS = /(^|\/)(fixtures?|examples?|samples?|benchmarks?|scripts?|vendor|third_party|\.[^/]+)\//i;

/** A likely place to begin reading. Shown as an invitation only. */
function suggestStart(files: readonly FileRecord[]): string | null {
  const readable = files.filter((file) => isRegular(file) && file.sizeBytes > 0 && file.sizeBytes <= 64 * 1024);
  const depth = (file: FileRecord) => file.path.split('/').length;
  const byDepth = (list: FileRecord[]) => list.sort((a, b) => depth(a) - depth(b) || comparePaths(a.path, b.path))[0];
  const sources = readable.filter((file) => roleOf(file.path) === 'source' && !SIDE_ROADS.test(file.path));
  const pick =
    byDepth(sources.filter((file) => canTravelFrom(file.path) && ENTRY_NAME.test(baseName(file.path)))) ??
    byDepth(sources.filter((file) => ENTRY_NAME.test(baseName(file.path)))) ??
    readable.find((file) => /^readme(\.|$)/i.test(file.path)) ??
    byDepth(sources) ??
    readable[0];
  return pick?.path ?? null;
}
