/** Keeps answers that can never change, because their address contains a full SHA. */
export interface AnswerStore {
  get(url: string): Promise<unknown>;
  set(url: string, answer: unknown): Promise<void>;
}

export const CACHE_LIMIT = 400;

export class MemoryStore implements AnswerStore {
  private readonly answers = new Map<string, unknown>();
  private readonly limit: number;

  constructor(limit = 80) {
    this.limit = limit;
  }

  async get(url: string): Promise<unknown> {
    const answer = this.answers.get(url);
    if (answer !== undefined) {
      this.answers.delete(url);
      this.answers.set(url, answer);
    }
    return answer;
  }

  async set(url: string, answer: unknown): Promise<void> {
    this.answers.delete(url);
    this.answers.set(url, answer);
    for (const oldest of this.answers.keys()) {
      if (this.answers.size <= this.limit) break;
      this.answers.delete(oldest);
    }
  }

  get size(): number {
    return this.answers.size;
  }
}

/** Survives reloads through the browser's Cache API. Every failure falls back to memory in silence. */
export class BrowserStore implements AnswerStore {
  private readonly memory = new MemoryStore();
  private readonly name = 'diffhaven-answers-v1';

  async get(url: string): Promise<unknown> {
    const quick = await this.memory.get(url);
    if (quick !== undefined) return quick;
    try {
      const cache = await caches.open(this.name);
      const response = await cache.match(url);
      if (!response) return undefined;
      const answer: unknown = await response.json();
      await this.memory.set(url, answer);
      return answer;
    } catch {
      return undefined;
    }
  }

  async set(url: string, answer: unknown): Promise<void> {
    await this.memory.set(url, answer);
    try {
      const cache = await caches.open(this.name);
      await cache.put(url, new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } }));
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - CACHE_LIMIT)).map((key) => cache.delete(key)));
    } catch {
      // Private windows and full disks may refuse; memory still holds the answer.
    }
  }
}
