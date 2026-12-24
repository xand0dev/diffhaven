import { SourceError } from '../domain/errors.ts';
import type { SnapshotSource } from '../domain/types.ts';

const port = () => import('virtual:demo-port').then((module) => module.default);

/** The bundled port project. It never touches the network beyond its own chunk. */
export const demoSource: SnapshotSource = {
  async load(_target, signal, onStage) {
    onStage('tree');
    const { snapshot } = await port();
    signal.throwIfAborted();
    return snapshot;
  },
  async readFile(_snapshot, file, signal) {
    const { contents } = await port();
    signal.throwIfAborted();
    const text = contents[file.path];
    if (text === undefined) throw new SourceError('malformed', `The demo has no file ${file.path}`);
    return { kind: 'text', text };
  },
  loadFolder: async (snapshot) => snapshot,
};
