import { folderOf, resolveRelative } from '../domain/paths.ts';
import { isRegular } from '../domain/roles.ts';
import type { Resolution, Snapshot } from '../domain/types.ts';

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

/** Follows a relative specifier to a file of the snapshot. Never guesses: several answers stay several. */
export function createResolver(snapshot: Pick<Snapshot, 'files' | 'complete'>): Resolver {
  const known = new Set(snapshot.files.filter(isRegular).map((file) => file.path));
  const existing = (candidates: readonly string[]) => candidates.filter((path) => known.has(path));

  return (fromPath, specifier) => {
    const clean = specifier.replace(/[?#].*$/, '');
    const target = resolveRelative(folderOf(fromPath), clean);
    if (target === null) return { status: 'unresolved', reason: 'outside-repository' };

    const folder = target === '' ? '' : `${target}/`;
    const asFolder = /(^|\/)\.{0,2}$/.test(clean);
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
      const found = existing(step);
      if (found.length === 1 && found[0] !== undefined) return { status: 'resolved', path: found[0] };
      if (found.length > 1) return { status: 'ambiguous', candidates: found };
    }
    return { status: 'unresolved', reason: snapshot.complete ? 'not-found' : 'partial-tree' };
  };
}
