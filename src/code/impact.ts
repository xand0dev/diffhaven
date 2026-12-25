import type { FileFacts, ImportGraph, Part, Use } from '../domain/graph.ts';
import { baseName, comparePaths } from '../domain/paths.ts';
import { canTravelFrom, roleOf } from '../domain/roles.ts';
import type { Change, ChangedFile } from '../domain/types.ts';
import { directUsers, reachOf } from './graph.ts';

/**
 * `broken`: the import asks for a name or a file that is gone. `shape`: what it imports is now declared in
 * another way. `inside`: what it imports does its work differently and is used as before.
 */
export type Level = 'broken' | 'shape' | 'inside';

/** A place that the change may have forgotten. */
export interface Finding {
  readonly path: string;
  /** The line of the import. */
  readonly line: number;
  readonly level: Level;
  /** `*` stands for the whole file. */
  readonly names: readonly string[];
  /** Changed members of these names that the file mentions, as far as they can be told: `Boat.sail`. */
  readonly members: readonly string[];
  /** The changed file that the names come from. */
  readonly target: string;
  /** The file that passes the names on, when the import does not point at the target itself. */
  readonly via: string | null;
}

/** One file of the review route, with the reason for its place. */
export interface ReviewStop {
  readonly path: string;
  readonly kind: 'source' | 'other' | 'test' | 'generated';
  /** Files that import it, and files that reach it through any number of imports. */
  readonly users: number;
  readonly reach: number;
  /** Test files among those that reach it. */
  readonly tests: number;
}

export interface Review {
  readonly stops: readonly ReviewStop[];
  readonly findings: readonly Finding[];
  /** Files outside the change that import a changed file, sorted. */
  readonly around: readonly string[];
}

const GENERATED = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|cargo\.lock|poetry\.lock|composer\.lock|gemfile\.lock|go\.sum)$|\.(snap|min\.js|min\.css|map)$|(^|\/)(__snapshots__|dist|generated|__generated__)\//i;
const SILENT = /^\s*(\/\/.*|\/\*.*|\*.*)?$/;
const WHOLE = '*';

/** What a new declaration can mean to a file that imports it: changed members that it mentions, or `null` for nothing. */
type Concern = (user: FileFacts) => readonly string[] | null;
const ANYBODY: Concern = () => [];

/** Names whose meaning the change touched, and names that it took away. An entry `*` in `touched` is the file as a whole. */
interface Edit {
  readonly touched: ReadonlyMap<string, Touch>;
  readonly gone: (name: string) => boolean;
}

interface Touch {
  readonly level: Level;
  readonly concerns: Concern;
}

/** `name: type`, `name(…)`, with the words that may stand before them. */
const MEMBER = /^\s*(?:(?:public|protected|static|override|async|abstract|readonly|declare|get|set|\*)\s+)*(['"]?)([\w$]+)\1\s*[?!]?\s*[(:<=;]/;

/**
 * A class with forty methods has many users, and few of them know the one that changed. When all that is new lies in members
 * with names, only files that mention these names are concerned, and files that build such a value when it now needs more.
 */
function concernsOf(part: Part, lines: readonly number[], cuts: ReadonlyMap<number, readonly string[]>): Concern {
  if (part.members.length === 0) return ANYBODY;
  const names = new Set<string>();
  let needsMore = false;
  for (const line of lines) {
    const member = part.members.find(({ from, to }) => line >= from && line <= to);
    const old = cuts.get(line);
    const [first] = old ?? [];
    if (!member && (first === undefined || !MEMBER.test(first))) return ANYBODY;
    for (const text of old ?? []) names.add(MEMBER.exec(text)?.[2] ?? '');
    if (!member) continue;
    names.add(member.name);
    needsMore ||= member.required && !old;
  }
  const required = part.members.filter((member) => member.required && !names.has(member.name));
  if (needsMore && required.length === 0) return ANYBODY;
  return ({ mentions, builds }) => {
    const known = mentions.filter((name) => names.has(name));
    return known.length > 0 || (needsMore && required.filter(({ name }) => builds.includes(name)).length * 2 >= required.length) ? known : null;
  };
}

/** Several declarations of one name: a file is concerned when one of them concerns it. */
function merge(answers: readonly (readonly string[] | null)[]): readonly string[] | null {
  const said = answers.filter((answer) => answer !== null);
  return said.length > 0 ? said.flat() : null;
}

function editOf(file: ChangedFile, facts: FileFacts | undefined): Edit {
  const never = () => false;
  if (file.status === 'added') return { touched: new Map(), gone: never };
  if (!facts || !file.hunks) {
    const silent = file.additions + file.deletions === 0;
    return { touched: new Map(silent ? [] : [[WHOLE, { level: 'inside', concerns: ANYBODY }]]), gone: never };
  }
  const added = new Set<number>();
  /** Lines before which something was taken out. */
  const cuts = new Map<number, string[]>();
  const removed: string[] = [];
  for (const { lines } of file.hunks) {
    let next = lines.find((line) => line.line !== null)?.line ?? 1;
    for (const { kind, text, line } of lines) {
      if (line !== null) next = line + 1;
      if (kind === 'removed') removed.push(text);
      if (kind === 'context' || SILENT.test(text)) continue;
      if (kind === 'added' && line !== null) added.add(line);
      else if (kind === 'removed') cuts.set(next, [...(cuts.get(next) ?? []), text]);
    }
  }
  const linesIn = ({ from, to }: Part) => [...[...added].filter((line) => line >= from && line <= to), ...[...cuts.keys()].filter((line) => line > from && line <= to)];
  const hit = facts.parts.filter((part) => linesIn(part).length > 0);
  // A line that was cut from the end of a body stands before the bracket that closes it.
  const unseen = (part: Part, line: number) => part.inner.some(([from, to]) => line >= from && line <= to + (added.has(line) ? 0 : 1));
  // A member that is new as a whole: its first line was added, and nothing was taken out where it stands.
  const joined = (part: Part, line: number) =>
    !cuts.has(line) && part.extra.some(([from, to]) => line >= from && line <= to && added.has(from) && ![...cuts.keys()].some((cut) => cut >= from && cut <= to));
  const reshaped = new Map<string, Concern[]>();
  for (const part of hit) {
    const open = linesIn(part).filter((line) => !unseen(part, line) && !joined(part, line));
    if (open.length > 0) for (const name of part.names) reshaped.set(name, [...(reshaped.get(name) ?? []), concernsOf(part, open, cuts)]);
  }
  const local = new Set(hit.flatMap(({ names, uses }) => (names.length > 0 ? names : uses)));
  for (let before = -1; before !== local.size; ) {
    before = local.size;
    for (const { names, uses } of facts.parts) if (uses.some((name) => local.has(name))) for (const name of names) local.add(name);
  }
  const touched = new Map(
    Object.entries(facts.exports).flatMap(([name, own]): [string, Touch][] => {
      const concerns = reshaped.get(own);
      return local.has(own) ? [[name, { level: concerns ? 'shape' : 'inside', concerns: (user) => merge((concerns ?? [ANYBODY]).map((concern) => concern(user))) }]] : [];
    }),
  );
  // CommonJS says too little about its names, so any edit is an edit of the whole.
  if (!facts.closed && facts.imports.every(({ kind }) => kind === 'dynamic') && added.size + cuts.size > 0 && Object.keys(facts.exports).length === 0) touched.set(WHOLE, { level: 'inside', concerns: ANYBODY });
  const before = removed.join('\n');
  const said = (name: string) => (name === 'default' ? /\bexport\s+default\b|\bas\s+default\b/ : new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`)).test(before);
  return { touched, gone: (name) => facts.closed && name !== WHOLE && !(name in facts.exports) && said(name) };
}

/** Follows every edited name to the files that import it, through the files that only pass it on. */
function findingsOf(change: Change, graph: ImportGraph): Finding[] {
  const inside = new Set(change.files.map((file) => file.path));
  const found = new Map<string, Finding & { names: string[]; members: string[] }>();
  const report = (use: Use, level: Finding['level'], name: string, target: string, via: string | null, members: readonly string[] = []) => {
    if (level !== 'broken' && inside.has(use.path)) return;
    const key = `${use.path}\n${target}\n${level}`;
    const known = found.get(key);
    if (!known) found.set(key, { path: use.path, line: use.line, level, names: [name], members: [...members], target, via });
    else if (!known.names.includes(name)) {
      known.names.push(name);
      known.members.push(...members);
    }
  };
  /** Every import of `from` learns what happened to `name`, which was declared in `target`. */
  const spread = (from: string, name: string, { level, concerns }: Touch, target: string, seen: Set<string>) => {
    if (seen.has(`${from}\n${name}`)) return;
    seen.add(`${from}\n${name}`);
    for (const use of graph.users.get(from) ?? []) {
      const via = from === target ? null : from;
      const position = use.names.indexOf(name);
      const all = use.names.includes(WHOLE);
      if (position < 0 && !all && name !== WHOLE) continue;
      // Whoever takes a file as a whole may never touch the name that is gone.
      const mine = position < 0 && all && level === 'broken' ? 'shape' : level;
      const user = graph.facts.get(use.path);
      if (use.kind !== 'reexport') {
        const known = mine === 'shape' && user ? concerns(user) : [];
        report(use, known ? mine : 'inside', name, target, via, known?.map((member) => `${name}.${member}`));
      } else if (all && use.as[0] === WHOLE) {
        if (name !== 'default' && !(name in (user?.exports ?? {}))) spread(use.path, name, { level, concerns }, target, seen);
      } else {
        if (mine === 'broken') report(use, mine, name, target, via);
        const onward = name === WHOLE || position < 0 ? use.as : use.as.filter((_, i) => use.names[i] === name);
        for (const next of onward) spread(use.path, next, { level: mine, concerns }, target, seen);
      }
    }
  };

  for (const file of change.files) {
    const old = file.status === 'removed' ? file.path : file.previousPath;
    for (const use of old === null ? [] : (graph.lost.get(old) ?? [])) {
      for (const name of use.names.length > 0 ? use.names : [WHOLE]) report(use, 'broken', name, old ?? file.path, null);
    }
    if (file.status === 'removed') continue;
    const { touched, gone } = editOf(file, graph.facts.get(file.path));
    const seen = new Set<string>();
    const asked = new Set((graph.users.get(file.path) ?? []).flatMap((use) => use.names));
    for (const name of asked) if (gone(name)) spread(file.path, name, { level: 'broken', concerns: ANYBODY }, file.path, seen);
    for (const [name, touch] of touched) spread(file.path, name, touch, file.path, seen);
  }
  return [...found.values()];
}

const LEVELS: readonly Level[] = ['broken', 'shape', 'inside'];
const KINDS: readonly ReviewStop['kind'][] = ['source', 'other', 'test', 'generated'];

function kindOf(path: string): ReviewStop['kind'] {
  if (GENERATED.test(path)) return 'generated';
  const role = roleOf(path);
  return role === 'source' ? 'source' : role === 'test' ? 'test' : 'other';
}

/** Puts the change in the order in which it is understood: what the rest stands on comes first, tests come last. */
export function review(change: Change, graph: ImportGraph): Review {
  const stops = change.files
    .filter((file) => file.status !== 'removed')
    .map(({ path }): ReviewStop => {
      const reach = reachOf(graph, path);
      return { path, kind: kindOf(path), users: directUsers(graph, path).length, reach: reach.size, tests: [...reach].filter((user) => roleOf(user) === 'test').length };
    })
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.reach - a.reach || b.users - a.users || Number(canTravelFrom(b.path)) - Number(canTravelFrom(a.path)) || comparePaths(a.path, b.path));

  const inside = new Set(change.files.map((file) => file.path));
  const around = new Set(change.files.flatMap(({ path }) => directUsers(graph, path)).filter((path) => !inside.has(path)));
  const weight = new Map(stops.map((stop, i) => [stop.path, i]));
  const findings = findingsOf(change, graph).sort(
    (a, b) =>
      LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) ||
      Number(roleOf(a.path) === 'test') - Number(roleOf(b.path) === 'test') ||
      (weight.get(a.target) ?? -1) - (weight.get(b.target) ?? -1) ||
      comparePaths(a.path, b.path),
  );
  for (const { path } of findings) if (!inside.has(path)) around.add(path);
  return { stops, findings, around: [...around].sort(comparePaths) };
}

/** What to call the reason of findings: the member that changed where it is known, else the name that is imported. */
export const reasonsOf = (findings: readonly Finding[]): string[] => [
  ...new Set(
    findings.flatMap(({ names, members, target }) =>
      names.flatMap((name) => {
        const own = members.filter((member) => member.startsWith(`${name}.`));
        // A default export has no name to put before the member.
        return own.length > 0 ? own.map((member) => (name === 'default' ? member.slice(name.length + 1) : member)) : [nameFor(name, target)];
      }),
    ),
  ),
];

/** A name for people: `default` says nothing without the file. */
export const nameFor = (name: string, target: string): string => (name === WHOLE ? baseName(target) : name === 'default' ? 'the default export' : name);
