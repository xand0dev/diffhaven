import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { DEMO_REF } from '../src/domain/repo-ref.ts';
import { normalizeSnapshot, type TreeEntry } from '../src/source/normalize.ts';

const MODULE_ID = 'virtual:demo-port';
const ROOT = fileURLToPath(new URL('../demo/port', import.meta.url));

export async function readDemoPort() {
  const names = await readdir(ROOT, { recursive: true, withFileTypes: true });
  const entries: TreeEntry[] = [];
  const contents: Record<string, string> = {};
  for (const item of names) {
    if (item.name.startsWith('.')) continue;
    const absolute = join(item.parentPath, item.name);
    const path = relative(ROOT, absolute).split(sep).join('/');
    if (item.isDirectory()) {
      entries.push({ path, mode: '040000', type: 'tree', sha: null });
      continue;
    }
    const text = await readFile(absolute, 'utf8');
    contents[path] = text;
    entries.push({ path, mode: '100644', type: 'blob', sha: null, size: Buffer.byteLength(text) });
  }
  const snapshot = normalizeSnapshot({
    ref: DEMO_REF,
    id: { kind: 'demo', version: 'v1' },
    entries,
    complete: true,
    lastCommit: null,
    suggestedPath: 'src/harbor/dispatch.ts',
  });
  return { snapshot, contents };
}

/** Turns the readable port project in `demo/port` into data at build time. */
export function demoSnapshot(): Plugin {
  const resolved = `\0${MODULE_ID}`;
  return {
    name: 'diffhaven:demo-port',
    resolveId: (id) => (id === MODULE_ID ? resolved : undefined),
    async load(id) {
      if (id !== resolved) return undefined;
      const port = await readDemoPort();
      for (const path of Object.keys(port.contents)) this.addWatchFile(join(ROOT, path));
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(port))});`;
    },
  };
}
