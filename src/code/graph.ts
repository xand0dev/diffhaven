import type { FileFacts, ImportGraph, Use } from '../domain/graph.ts';
import { comparePaths } from '../domain/paths.ts';
import type { Resolver } from './resolve.ts';

export interface GraphInput {
  readonly facts: ReadonlyMap<string, FileFacts>;
  readonly total: number;
  readonly resolve: Resolver;
  /** Resolves against the files that the change took away, if there are any. */
  readonly resolveGone?: Resolver | null;
}

/** Turns what each file says into who is used by whom. An import with several possible targets counts for none of them. */
export function buildGraph({ facts, total, resolve, resolveGone = null }: GraphInput): ImportGraph {
  const users = new Map<string, Use[]>();
  const lost = new Map<string, Use[]>();
  const targets = new Map<string, string[]>();
  const add = (to: Map<string, Use[]>, target: string, use: Use) => {
    const list = to.get(target);
    if (list) list.push(use);
    else to.set(target, [use]);
  };
  for (const [path, { imports }] of facts) {
    const found = new Set<string>();
    for (const { specifier, line, names, as, kind } of imports) {
      const use: Use = { path, line, names, as, kind };
      const resolution = resolve(path, specifier);
      if (resolution.status === 'resolved') {
        if (resolution.path === path) continue;
        add(users, resolution.path, use);
        found.add(resolution.path);
      } else if (resolution.status === 'unresolved' && resolveGone) {
        const gone = resolveGone(path, specifier);
        if (gone.status === 'resolved') add(lost, gone.path, use);
      }
    }
    targets.set(path, [...found].sort(comparePaths));
  }
  for (const list of [...users.values(), ...lost.values()]) list.sort((a, b) => comparePaths(a.path, b.path) || a.line - b.line);
  return { users, targets, lost, facts, total, read: facts.size };
}

/** Everything that reaches a file through any number of imports, without the file itself. */
export function reachOf({ users }: ImportGraph, path: string): ReadonlySet<string> {
  const reached = new Set<string>();
  const open = [path];
  for (let at = open.pop(); at !== undefined; at = open.pop()) {
    for (const use of users.get(at) ?? []) {
      if (use.path === path || reached.has(use.path)) continue;
      reached.add(use.path);
      open.push(use.path);
    }
  }
  return reached;
}

/** The files that import a file themselves. */
export const directUsers = ({ users }: ImportGraph, path: string): readonly string[] => [...new Set((users.get(path) ?? []).map((use) => use.path))];
