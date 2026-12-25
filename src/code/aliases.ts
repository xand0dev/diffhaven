import { baseName, comparePaths, folderOf, resolveRelative } from '../domain/paths.ts';

/** Files that say what a name without dots means: TypeScript settings and package descriptions. */
const SETTINGS = /^(tsconfig(\.[\w-]+)?|jsconfig|package)\.json$/;
export const isSettings = (path: string): boolean => SETTINGS.test(baseName(path)) && !/(^|\/)node_modules\//.test(path);

/**
 * Places in the repository that a bare specifier may mean, best first. An empty list means a package from outside.
 * `sure` is set when a rule names this specifier, so that a miss is a miss and not a package.
 */
export interface Meaning {
  readonly places: readonly string[];
  readonly sure: boolean;
}
export type Aliases = (fromPath: string, specifier: string) => Meaning;

export const NO_ALIASES: Aliases = () => ({ places: [], sure: false });

type Json = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** JSON as people write it in settings: with comments and trailing commas. */
export function parseSettings(text: string): Json | null {
  const clean = text
    .replace(/^\uFEFF/, '')
    .replace(/("(?:[^"\\\n]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string: string | undefined) => string ?? '')
    .replace(/("(?:[^"\\\n]|\\.)*")|,(?=\s*[}\]])/g, (_, string: string | undefined) => string ?? '');
  try {
    const value: unknown = JSON.parse(clean);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

interface Paths {
  /** Bare names are also looked for here. */
  readonly root: string | null;
  readonly rules: readonly (readonly [pattern: string, targets: readonly string[]])[];
}

const join = (folder: string, path: string): string | null => resolveRelative(folder, path);

/** The part that `*` stands for, or `null` when the pattern does not fit. */
function fit(pattern: string, text: string): string | null {
  const star = pattern.indexOf('*');
  if (star < 0) return pattern === text ? '' : null;
  const [head, tail] = [pattern.slice(0, star), pattern.slice(star + 1)];
  return text.length >= head.length + tail.length && text.startsWith(head) && text.endsWith(tail) ? text.slice(head.length, text.length - tail.length) : null;
}

/** Exact patterns first, then the longest beginning, as TypeScript and Node choose. */
const byPrecision = (a: readonly [string, unknown], b: readonly [string, unknown]): number =>
  Number(a[0].includes('*')) - Number(b[0].includes('*')) || b[0].indexOf('*') - a[0].indexOf('*');

function readPaths(path: string, settings: ReadonlyMap<string, Json>, seen: ReadonlySet<string> = new Set()): Paths | null {
  const json = settings.get(path);
  if (!json || seen.has(path)) return null;
  const folder = folderOf(path);
  const options = isObject(json.compilerOptions) ? json.compilerOptions : {};
  const local = (text: string) => text.replace(/^\$\{configDir\}\/?/, './');
  const root = typeof options.baseUrl === 'string' ? join(folder, local(options.baseUrl)) : null;
  if (isObject(options.paths)) {
    const rules = Object.entries(options.paths).map(([pattern, targets]): [string, string[]] => [
      pattern,
      (Array.isArray(targets) ? targets : []).flatMap((target) => (typeof target === 'string' ? (join(root ?? folder, local(target)) ?? []) : [])),
    ]);
    return { root, rules: rules.sort(byPrecision) };
  }
  if (root !== null) return { root, rules: [] };
  for (const parent of [json.extends].flat().reverse()) {
    if (typeof parent !== 'string' || !parent.startsWith('.')) continue;
    const target = join(folder, parent);
    const inherited = target === null ? null : readPaths(settings.has(target) ? target : `${target}.json`, settings, new Set([...seen, path]));
    if (inherited) return inherited;
  }
  return null;
}

/** Strings inside `exports`, whatever the conditions around them, those for the source first. */
function leaves(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (!isObject(value)) return [];
  const rank = (key: string) => (key === 'source' || key === 'development' ? 0 : key === 'types' ? 2 : 1);
  return Object.entries(value).sort(([a], [b]) => rank(a) - rank(b)).flatMap(([, item]) => leaves(item));
}

const BUILT = /^(?:dist|lib|build|out|output|es|esm|cjs|types)\/(?:(?:es|esm|cjs|types|src)\/)?/;

/** What a package answers with, followed by the source that such an answer is usually built from. */
function answers(folder: string, targets: readonly string[]): string[] {
  const clean = targets.map((target) => target.replace(/^\.\//, ''));
  const source = clean.filter((target) => BUILT.test(target)).map((target) => target.replace(BUILT, 'src/').replace(/(\.d)?\.[mc]?[jt]sx?$/, ''));
  return [...new Set([...clean.filter((target) => !/\.d\.[mc]?ts$/.test(target)), ...source])].flatMap((target) => join(folder, target) ?? []);
}

function subpath(table: unknown, key: string): string[] {
  if (!isObject(table)) return key === '.' ? leaves(table) : [];
  if (!Object.keys(table).some((name) => name.startsWith('.') || name.startsWith('#'))) return key === '.' ? leaves(table) : [];
  for (const [pattern, value] of Object.entries(table).sort(byPrecision)) {
    const rest = fit(pattern, key);
    if (rest !== null) return leaves(value).map((target) => target.replaceAll('*', rest));
  }
  return [];
}

/** Reads every settings file once and answers for all imports of the repository. */
export function readAliases(texts: ReadonlyMap<string, string>): Aliases {
  const settings = new Map<string, Json>();
  for (const path of [...texts.keys()].sort(comparePaths)) {
    const json = parseSettings(texts.get(path) ?? '');
    if (json) settings.set(path, json);
  }
  const pathsIn = new Map<string, Paths>();
  const packages = new Map<string, string | null>();
  for (const path of settings.keys()) {
    const [name, folder] = [baseName(path), folderOf(path)];
    if (name === 'package.json') {
      const own = settings.get(path)?.name;
      // Two packages with one name are examples or fixtures; nobody can say which one is meant.
      if (typeof own === 'string' && own !== '') packages.set(own, packages.has(own) ? null : folder);
      continue;
    }
    const paths = readPaths(path, settings);
    // A folder may keep its rules beside `tsconfig.json`, which then only refers to them.
    if (paths && (!pathsIn.has(folder) || name === 'tsconfig.json')) pathsIn.set(folder, paths);
  }
  const upwards = function* (from: string) {
    for (let folder = folderOf(from); ; folder = folderOf(folder)) {
      yield folder;
      if (folder === '') return;
    }
  };

  return (fromPath, specifier) => {
    if (specifier.startsWith('#')) {
      for (const folder of upwards(fromPath)) {
        const own = settings.get(folder === '' ? 'package.json' : `${folder}/package.json`);
        if (own) {
          const places = answers(folder, subpath(own.imports, specifier));
          if (places.length > 0) return { places, sure: true };
          break;
        }
      }
    }
    for (const folder of upwards(fromPath)) {
      const paths = pathsIn.get(folder);
      if (!paths) continue;
      for (const [pattern, targets] of paths.rules) {
        const rest = fit(pattern, specifier);
        if (rest !== null) return { places: targets.map((target) => target.replace('*', rest)), sure: pattern !== '*' };
      }
      if (paths.root !== null) {
        const place = join(paths.root, specifier);
        if (place) return { places: [place, ...inPackage(specifier)], sure: false };
      }
      break;
    }
    const places = inPackage(specifier);
    return { places, sure: places.length > 0 };
  };

  function inPackage(specifier: string): string[] {
    const [, name = '', rest = ''] = /^(@[^/]+\/[^/]+|[^@/][^/]*)(?:\/(.*))?$/.exec(specifier) ?? [];
    const folder = packages.get(name);
    if (folder === undefined || folder === null) return [];
    const json = settings.get(folder === '' ? 'package.json' : `${folder}/package.json`) ?? {};
    if (json.exports !== undefined) {
      const found = answers(folder, subpath(json.exports, rest === '' ? '.' : `./${rest}`));
      if (found.length > 0) return found;
    }
    if (rest !== '') return [join(folder, rest), join(folder, `src/${rest}`)].filter((place) => place !== null);
    const mains = [json.source, json.module, json.main, json.types].filter((item) => typeof item === 'string');
    return [...answers(folder, mains), ...['src/index', 'index'].flatMap((entry) => join(folder, entry) ?? [])];
  }
}
