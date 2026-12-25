import { SourceError } from '../domain/errors.ts';
import type { FileContent, FileRecord, Snapshot, SnapshotSource } from '../domain/types.ts';

const ports = () => import('virtual:demo-port').then((module) => module.default);

async function readFile(snapshot: Snapshot, file: FileRecord, signal: AbortSignal): Promise<FileContent> {
  const { port, change } = await ports();
  signal.throwIfAborted();
  const text = (snapshot.change ? change : port).contents[file.path];
  if (text === undefined) throw new SourceError('malformed', `The demo has no file ${file.path}`);
  return { kind: 'text', text };
}

/** The bundled port project and its one pull request. They never touch the network beyond their own chunk. */
export const demoSource: SnapshotSource = {
  async load(target, signal, onStage) {
    onStage('tree');
    const { port, change } = await ports();
    signal.throwIfAborted();
    if (target.pull === undefined) return port.snapshot;
    if (target.pull !== change.snapshot.change?.number) throw new SourceError('no-pull', 'The demo has one pull request');
    return change.snapshot;
  },
  readFile,
  skim: readFile,
  loadFolder: async (snapshot) => snapshot,
};
