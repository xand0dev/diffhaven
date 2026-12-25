import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { comparePaths } from '../src/domain/paths.ts';
import { DEMO_REF } from '../src/domain/repo-ref.ts';
import type { Change, Snapshot } from '../src/domain/types.ts';
import { normalizeSnapshot, type TreeEntry } from '../src/source/normalize.ts';
import { changedFile } from './difference.ts';

const MODULE_ID = 'virtual:demo-port';
const ROOT = fileURLToPath(new URL('../demo/port', import.meta.url));
const CHANGE = fileURLToPath(new URL('../demo/change', import.meta.url));

type Contents = Readonly<Record<string, string>>;
export interface Port {
  readonly snapshot: Snapshot;
  readonly contents: Contents;
}

async function readFiles(root: string): Promise<Contents> {
  const contents: Record<string, string> = {};
  for (const item of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (item.name.startsWith('.') || item.isDirectory()) continue;
    const absolute = join(item.parentPath, item.name);
    contents[relative(root, absolute).split(sep).join('/')] = await readFile(absolute, 'utf8');
  }
  return contents;
}

function toPort(contents: Contents, change: Change | null): Port {
  const folders = new Set(Object.keys(contents).flatMap((path) => path.split('/').slice(0, -1).map((_, i, all) => all.slice(0, i + 1).join('/'))));
  const entries: TreeEntry[] = [
    ...[...folders].map((path) => ({ path, mode: '040000', type: 'tree', sha: null })),
    ...Object.entries(contents).map(([path, text]) => ({ path, mode: '100644', type: 'blob', sha: null, size: Buffer.byteLength(text) })),
  ];
  const snapshot = normalizeSnapshot({
    ref: DEMO_REF,
    id: { kind: 'demo', version: 'v1' },
    entries,
    lastCommit: null,
    suggestedPath: 'src/harbor/dispatch.ts',
    change,
  });
  return { snapshot, contents };
}

export const readDemoPort = async (): Promise<Port> => toPort(await readFiles(ROOT), null);

/** The port with the bundled pull request applied. The difference is computed here, never written by hand. */
export async function readDemoChange(): Promise<Port> {
  const [before, over, about] = await Promise.all([
    readFiles(ROOT),
    readFiles(join(CHANGE, 'files')),
    readFile(join(CHANGE, 'pull-request.json'), 'utf8').then((text) => JSON.parse(text) as Omit<Change, 'files' | 'total' | 'outdated'> & { removed: string[] }),
  ]);
  const { removed, ...head } = about;
  const after = Object.fromEntries(Object.entries({ ...before, ...over }).filter(([path]) => !removed.includes(path)));
  const files = [...Object.keys(over), ...removed].sort(comparePaths).map((path) => changedFile(path, before[path], after[path]));
  return toPort(after, { ...head, files, total: files.length, outdated: false });
}

/** Turns the readable port project in `demo/port`, and the change in `demo/change`, into data at build time. */
export function demoSnapshot(): Plugin {
  const resolved = `\0${MODULE_ID}`;
  return {
    name: 'diffhaven:demo-port',
    resolveId: (id) => (id === MODULE_ID ? resolved : undefined),
    async load(id) {
      if (id !== resolved) return undefined;
      const [port, change] = await Promise.all([readDemoPort(), readDemoChange()]);
      for (const root of [ROOT, CHANGE]) for (const path of Object.keys(await readFiles(root))) this.addWatchFile(join(root, path));
      return `export default JSON.parse(${JSON.stringify(JSON.stringify({ port, change }))});`;
    },
  };
}
