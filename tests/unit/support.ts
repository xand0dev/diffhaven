import { normalizeSnapshot, type TreeEntry } from '../../src/source/normalize.ts';
import type { RepoRef, Snapshot } from '../../src/domain/types.ts';

export const REF: RepoRef & { kind: 'github' } = { kind: 'github', owner: 'some', name: 'project' };
export const COMMIT = 'c'.repeat(40);
export const TREE = 'd'.repeat(40);

export const shaOf = (text: string): string =>
  [...text].reduce((sum, character) => (sum * 31n + BigInt(character.codePointAt(0) ?? 0)) & ((1n << 160n) - 1n), 7n).toString(16).padStart(40, '0');

export const blob = (path: string, size = 900): TreeEntry => ({ path, mode: '100644', type: 'blob', sha: shaOf(path), size });

export const snapshotOf = (entries: readonly (string | TreeEntry)[], pending: readonly string[] = []): Snapshot =>
  normalizeSnapshot({
    ref: REF,
    id: { kind: 'github', commitSha: COMMIT, treeSha: TREE },
    entries: entries.map((entry) => (typeof entry === 'string' ? blob(entry) : entry)),
    pending,
    lastCommit: null,
  });

/** A repository of any size with uneven folders. */
export function synthetic(count: number): string[] {
  const areas = ['src/app', 'src/ui', 'src/data/models', 'packages/core/lib', 'packages/web/src', 'docs', 'tests', 'scripts', 'assets/icons'];
  return Array.from({ length: count }, (_, i) => {
    const area = areas[(i * 7) % areas.length] ?? 'src';
    return `${area}/part${Math.floor(i / 40) % 23}/file-${i}.${i % 11 === 0 ? 'md' : i % 7 === 0 ? 'json' : 'ts'}`;
  });
}
