import { factsOf } from '../code/facts.ts';

/** Reads syntax away from the thread that draws. One message is one file. */
self.addEventListener('message', ({ data }: MessageEvent<{ id: number; path: string; text: string }>) => {
  self.postMessage({ id: data.id, facts: factsOf(data.path, data.text) });
});
