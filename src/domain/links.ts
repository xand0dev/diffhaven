import type { Snapshot } from './types.ts';

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

/** Address of a file at the pinned commit, or `null` for the demo, which is not on GitHub. */
export function githubFileUrl(snapshot: Snapshot, path: string, line: number | null): string | null {
  if (snapshot.ref.kind !== 'github' || snapshot.id.kind !== 'github') return null;
  const { owner, name } = snapshot.ref;
  const anchor = line && line > 1 ? `#L${line}` : '';
  // Markdown and other rendered files ignore line anchors without the plain view.
  const plain = anchor && /\.(md|mdx|markdown|rst|adoc|ipynb|svg)$/i.test(path) ? '?plain=1' : '';
  return `https://github.com/${owner}/${name}/blob/${snapshot.id.commitSha}/${encodePath(path)}${plain}${anchor}`;
}

/** The pull request on GitHub; with a path, the file in its list of changes. */
export function githubPullUrl({ ref, change }: Snapshot): string | null {
  return ref.kind === 'github' && change ? `https://github.com/${ref.owner}/${ref.name}/pull/${change.number}` : null;
}

export function githubRepoUrl(snapshot: Snapshot): string | null {
  if (snapshot.ref.kind !== 'github' || snapshot.id.kind !== 'github') return null;
  return `https://github.com/${snapshot.ref.owner}/${snapshot.ref.name}/tree/${snapshot.id.commitSha}`;
}
