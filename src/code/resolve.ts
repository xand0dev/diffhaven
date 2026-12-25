import { folderOf, resolveRelative } from '../domain/paths.ts';
import { isRegular } from '../domain/roles.ts';
import type { Resolution, Snapshot } from '../domain/types.ts';
import { NO_ALIASES, type Aliases } from './aliases.ts';

const EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
const DECLARATIONS = ['.d.ts', '.d.mts', '.d.cts'];

/** TypeScript lets an import name the file it will be compiled to. */
const SOURCE_OF: Readonly<Record<string, readonly string[]>> = {
  '.js': ['.ts', '.tsx', '.d.ts'],
  '.jsx': ['.tsx'],
  '.mjs': ['.mts', '.d.mts'],
  '.cjs': ['.cts', '.d.cts'],
};

export const isRelative = (specifier: string): boolean => /^\.\.?(\/|$)/.test(specifier);

export type Resolver = (fromPath: string, specifier: string) => Resolution;

/**
 * Follows a specifier to a file of the snapshot. Never guesses: several answers stay several. Names without dots are
 * looked up in the project's own settings, and what these do not know is a package from outside.
 */
export function createResolver(snapshot: Pick<Snapshot, 'files' | 'complete'>, aliases: Aliases = NO_ALIASES): Resolver {
  const known = new Set(snapshot.files.filter(isRegular).map((file) => file.path));
  const missing: Resolution = { status: 'unresolved', reason: snapshot.complete ? 'not-found' : 'partial-tree' };

  const find = (target: string, asFolder: boolean): Resolution | null => {
    const folder = target === '' ? '' : `${target}/`;
    const written = /\.[mc]?jsx?$/.exec(target)?.[0] ?? '';
    const stem = target.slice(0, target.length - written.length);
    const index = (extensions: readonly string[]) => extensions.map((extension) => `${folder}index${extension}`);
    const steps: readonly (readonly string[])[] = [
      ...(asFolder
        ? []
        : [
            [target],
            (SOURCE_OF[written] ?? []).map((extension) => stem + extension),
            EXTENSIONS.map((extension) => target + extension),
            DECLARATIONS.map((extension) => target + extension),
          ]),
      index(EXTENSIONS),
      index(DECLARATIONS),
    ];
    for (const step of steps) {
      const found = step.filter((path) => known.has(path));
      if (found.length === 1 && found[0] !== undefined) return { status: 'resolved', path: found[0] };
      if (found.length > 1) return { status: 'ambiguous', candidates: found };
    }
    return null;
  };

  return (fromPath, specifier) => {
    const clean = specifier.replace(/[?].*$/, '').replace(/(?!^)#.*$/, '');
    if (!isRelative(clean)) {
      const { places, sure } = aliases(fromPath, clean);
      for (const place of places) {
        const found = find(place.replace(/\/$/, ''), place.endsWith('/'));
        if (found) return found;
      }
      return sure ? missing : { status: 'unresolved', reason: 'package' };
    }
    const target = resolveRelative(folderOf(fromPath), clean);
    if (target === null) return { status: 'unresolved', reason: 'outside-repository' };
    return find(target, /(^|\/)\.{0,2}$/.test(clean)) ?? missing;
  };
}
