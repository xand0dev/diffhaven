import type { FileFacts } from '../domain/graph.ts';

/** Turns the text of a file into facts about its imports. `null` when the file cannot be parsed. */
export interface FactReader {
  read(path: string, text: string): Promise<FileFacts | null>;
  close(): void;
}

/** Reads on the calling thread. For tests, and for browsers that refuse a worker. */
export const plainReader = (): FactReader => ({
  read: async (path, text) => (await import('../code/facts.ts')).factsOf(path, text),
  close: () => undefined,
});

/** Reads in a worker, so that a project of two thousand files does not stop the boat. */
export function workerReader(): FactReader {
  const plain = plainReader();
  const waiting = new Map<number, { path: string; text: string; done: (facts: Promise<FileFacts | null>) => void }>();
  let worker: Worker | null = null;
  let last = 0;
  const giveUp = () => {
    worker?.terminate();
    worker = null;
    for (const { path, text, done } of waiting.values()) done(plain.read(path, text));
    waiting.clear();
  };
  try {
    worker = new Worker(new URL('./facts.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }: MessageEvent<{ id: number; facts: FileFacts | null }>) => {
      waiting.get(data.id)?.done(Promise.resolve(data.facts));
      waiting.delete(data.id);
    });
    worker.addEventListener('error', giveUp);
  } catch {
    // The plain way takes over.
  }
  return {
    read(path, text) {
      if (!worker) return plain.read(path, text);
      const id = ++last;
      return new Promise((resolve) => {
        waiting.set(id, { path, text, done: resolve });
        worker?.postMessage({ id, path, text });
      });
    },
    close() {
      worker?.terminate();
      worker = null;
      waiting.clear();
    },
  };
}
