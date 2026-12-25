import { isSettings, readAliases, type Aliases } from '../code/aliases.ts';
import { buildGraph } from '../code/graph.ts';
import { createResolver, type Resolver } from '../code/resolve.ts';
import { SourceError } from '../domain/errors.ts';
import type { FileFacts, ImportGraph } from '../domain/graph.ts';
import { comparePaths, folderOf } from '../domain/paths.ts';
import { canTravelFrom, isRegular, roleOf } from '../domain/roles.ts';
import type { FileRecord, Snapshot, SnapshotSource } from '../domain/types.ts';
import type { AnswerStore } from '../source/cache.ts';
import { PREVIEW_LIMIT } from '../source/content.ts';
import type { FactReader } from './reader.ts';

/** Everything that is known about who imports whom in one snapshot. */
export interface Atlas {
  readonly graph: ImportGraph;
  readonly resolve: Resolver;
}

export interface SurveyTools {
  readonly source: SnapshotSource;
  /** Keeps what was learned about a repository. Files are known by their content, so a new commit costs only its news. */
  readonly store: AnswerStore;
  readonly reader: FactReader;
}

/** Files above this number are counted, not read. */
export const MOST_FILES = 3000;
const MOST_SETTINGS = 400;
const AT_ONCE = 24;
/** So many failures in a row mean that the network is gone, not that a file is odd. */
const PATIENCE = 12;

const readable = (file: FileRecord) => isRegular(file) && file.sizeBytes <= PREVIEW_LIMIT && !/(^|\/)node_modules\//.test(file.path);
const depth = (path: string) => path.split('/').length;

interface Known {
  readonly facts: Readonly<Record<string, FileFacts>>;
  readonly texts: Readonly<Record<string, string>>;
}

const keyOf = ({ ref }: Snapshot): string | null => (ref.kind === 'github' ? `https://diffhaven.invalid/facts/v3/${ref.owner}/${ref.name}` : null);

function isKnown(value: unknown): value is Known {
  return typeof value === 'object' && value !== null && 'facts' in value && 'texts' in value;
}

/** Runs over a list with a few hands. Ends early when the source asks for a pause or stops answering. */
async function each<T>(items: readonly T[], signal: AbortSignal, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failures = 0;
  const hand = async () => {
    while (next < items.length && failures < PATIENCE) {
      const item = items[next++];
      if (item === undefined) return;
      try {
        await work(item);
        failures = 0;
      } catch (error) {
        signal.throwIfAborted();
        failures = error instanceof SourceError && error.kind === 'rate-limited' ? PATIENCE : failures + 1;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, hand));
  signal.throwIfAborted();
}

/** Reads the imports of a whole project. What could not be read is missing from the count and never guessed. */
export async function survey(snapshot: Snapshot, { source, store, reader }: SurveyTools, signal: AbortSignal, report: (read: number, total: number) => void): Promise<Atlas> {
  const changed = new Set(snapshot.change?.files.map((file) => file.path));
  const rank = ({ path }: FileRecord) => (changed.has(path) ? 0 : roleOf(path) === 'source' ? 1 : 2);
  const all = snapshot.files.filter((file) => canTravelFrom(file.path) && readable(file));
  const files = [...all].sort((a, b) => rank(a) - rank(b) || comparePaths(a.path, b.path)).slice(0, MOST_FILES);
  const settings = snapshot.files.filter((file) => isSettings(file.path) && readable(file)).sort((a, b) => depth(a.path) - depth(b.path)).slice(0, MOST_SETTINGS);

  const key = keyOf(snapshot);
  const stored = key === null ? undefined : await store.get(key);
  signal.throwIfAborted();
  const old: Known = isKnown(stored) ? stored : { facts: {}, texts: {} };
  const kept: { facts: Record<string, FileFacts>; texts: Record<string, string> } = { facts: {}, texts: {} };
  const facts = new Map<string, FileFacts>();
  const texts = new Map<string, string>();
  let done = 0;
  let news = 0;

  report(0, all.length);
  const learn = async (file: FileRecord): Promise<void> => {
    const known = file.blobSha === null ? undefined : (old.facts[file.blobSha] ?? kept.facts[file.blobSha]);
    let own = known ?? null;
    if (!known) {
      const content = await source.skim(snapshot, file, signal);
      own = content.kind === 'text' ? await reader.read(file.path, content.text) : null;
      signal.throwIfAborted();
      news++;
    }
    if (own) {
      facts.set(file.path, own);
      if (file.blobSha !== null) kept.facts[file.blobSha] = own;
    }
    report(++done, all.length);
  };
  const quote = async (file: FileRecord): Promise<void> => {
    let text = file.blobSha === null ? undefined : old.texts[file.blobSha];
    if (text === undefined) {
      const content = await source.skim(snapshot, file, signal);
      text = content.kind === 'text' ? content.text : '';
      news++;
    }
    texts.set(file.path, text);
    if (file.blobSha !== null) kept.texts[file.blobSha] = text;
  };
  await each(settings, signal, quote);
  await each(files, signal, learn);
  if (key !== null && news > 0) await store.set(key, kept);
  signal.throwIfAborted();

  const aliases = readAliases(texts);
  const resolve = createResolver(snapshot, aliases);
  const gone = (snapshot.change?.files ?? []).flatMap((file) => (file.status === 'removed' ? [file.path] : (file.previousPath ?? [])));
  const resolveGone =
    gone.length === 0
      ? null
      : createResolver({ files: gone.map((path) => ({ path, blobSha: null, mode: 'regular', sizeBytes: 1 })), complete: true }, aliases);
  return { graph: buildGraph({ facts, total: all.length, resolve, resolveGone }), resolve };
}

/** The rules that hold for one file: the settings in the folders above it. Enough to follow its own imports. */
export async function nearbyAliases(snapshot: Snapshot, path: string, source: SnapshotSource, signal: AbortSignal): Promise<Aliases> {
  const above = new Set<string>(['']);
  for (let folder = folderOf(path); folder !== ''; folder = folderOf(folder)) above.add(folder);
  const texts = new Map<string, string>();
  await each(snapshot.files.filter((file) => isSettings(file.path) && above.has(folderOf(file.path)) && readable(file)), signal, async (file) => {
    const content = await source.skim(snapshot, file, signal);
    if (content.kind === 'text') texts.set(file.path, content.text);
  });
  return readAliases(texts);
}
