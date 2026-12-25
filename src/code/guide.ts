import type { ImportGraph } from '../domain/graph.ts';
import { baseName, comparePaths } from '../domain/paths.ts';
import { canTravelFrom, roleOf } from '../domain/roles.ts';
import type { Snapshot } from '../domain/types.ts';
import { directUsers, reachOf } from './graph.ts';

export interface GuideStop {
  readonly path: string;
  readonly why: 'readme' | 'entry' | 'hub' | 'conductor' | 'test';
  /** Files that import it, for a hub; files that it imports, for a conductor. */
  readonly count: number;
  /** The file that a test shows in use. */
  readonly of: string | null;
}

/** Places that show how a project is used or built, not what it is. */
const ASIDE = /(^|\/)(fixtures?|__fixtures__|__mocks__|mocks?|examples?|samples?|demos?|playgrounds?|benchmarks?|bench|docs?|website|templates?|vendor|third_party|scripts?|dist|build|\.[^/]+)\//i;
const HUBS = 3;
/** Files that only list other files explain nothing themselves. */
const BARREL = 0.8;

/** A short walk through an unknown project. Every stop has a reason that can be counted. */
export function guide(snapshot: Snapshot, graph: ImportGraph): readonly GuideStop[] {
  const stops: GuideStop[] = [];
  const add = (path: string, why: GuideStop['why'], count = 0, of: string | null = null) => {
    if (!stops.some((stop) => stop.path === path)) stops.push({ path, why, count, of });
  };
  const readme = snapshot.files.find((file) => /^readme(\.|$)/i.test(file.path));
  if (readme) add(readme.path, 'readme');

  const own = [...graph.facts.keys()].filter((path) => roleOf(path) === 'source' && !ASIDE.test(path) && !/\.(config|d)\.[mc]?[jt]s$/.test(path));
  const { suggestedPath } = snapshot;
  if (suggestedPath !== null && own.includes(suggestedPath)) add(suggestedPath, 'entry');

  const passesOn = (path: string) => {
    const facts = graph.facts.get(path);
    const handed = Object.values(facts?.exports ?? {}).filter((local) => local === '').length;
    const made = (facts?.parts ?? []).length;
    const stars = (facts?.imports ?? []).filter(({ kind, names }) => kind === 'reexport' && names.includes('*')).length;
    return handed + stars > 0 && (handed + stars) / (handed + stars + made) >= BARREL;
  };
  const real = own.filter((path) => !passesOn(path));
  const usersOf = (path: string) => directUsers(graph, path).filter((user) => roleOf(user) !== 'test' && !ASIDE.test(user)).length;
  const hubs = real.map((path) => ({ path, count: usersOf(path) })).filter(({ count }) => count > 1).sort((a, b) => b.count - a.count || comparePaths(a.path, b.path));

  // One crowded folder must not fill the whole walk.
  const perFolder = new Map<string, number>();
  const folder = (path: string) => path.split('/').slice(0, -1).join('/');
  let taken = 0;
  for (const { path, count } of hubs) {
    if (taken >= HUBS) break;
    const used = perFolder.get(folder(path)) ?? 0;
    if (used >= 2 || stops.some((stop) => stop.path === path)) continue;
    perFolder.set(folder(path), used + 1);
    add(path, 'hub', count);
    taken++;
  }

  const conductor = real
    .filter((path) => !stops.some((stop) => stop.path === path))
    .map((path) => ({ path, count: (graph.targets.get(path) ?? []).length }))
    .filter(({ count }) => count > 2)
    .sort((a, b) => b.count - a.count || comparePaths(a.path, b.path))[0];
  if (conductor) add(conductor.path, 'conductor', conductor.count);

  for (const { path } of stops.filter(({ why }) => why === 'hub' || why === 'conductor' || why === 'entry')) {
    const stem = baseName(path).replace(/\..*$/, '');
    const tests = [...reachOf(graph, path)].filter((user) => roleOf(user) === 'test' && canTravelFrom(user));
    const direct = new Set(directUsers(graph, path));
    const [best] = tests
      .filter((test) => direct.has(test))
      .sort((a, b) => Number(!baseName(a).startsWith(stem)) - Number(!baseName(b).startsWith(stem)) || comparePaths(a, b));
    if (best) {
      add(best, 'test', 0, path);
      break;
    }
  }
  return stops;
}
