import { DEMO_REF, githubRef, parseRepoAddress } from '../domain/repo-ref.ts';
import type { RepoRef } from '../domain/types.ts';

/** Questions that the map answers. `users` needs a file. */
export type Question = 'users' | 'start';

/** What an address of this site points at. */
export type Address =
  | { readonly kind: 'landing' }
  | { readonly kind: 'invalid' }
  | {
      readonly kind: 'city';
      readonly ref: RepoRef;
      readonly commitSha: string | null;
      readonly path: string | null;
      readonly line: number | null;
      /** On the boat; the file, if there is one, is where it goes. */
      readonly sail?: boolean;
      /** The number of the pull request whose head this is. */
      readonly pull?: number;
      /** What the whole city is asked: who uses the file, or where to begin. */
      readonly view?: Question;
    };

const SHA = /^[0-9a-f]{40}$/i;

export function formatAddress(address: Exclude<Address, { kind: 'invalid' }>): string {
  if (address.kind === 'landing') return '#/';
  const { ref, commitSha, path, line, sail, pull, view } = address;
  const root = ref.kind === 'demo' ? `demo/${ref.version}` : `repo/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}`;
  const pin = ref.kind === 'github' && commitSha ? `/${commitSha}` : '';
  const query = [
    ...(path === null ? [] : [`file=${encodeURIComponent(path)}`]),
    ...(path !== null && line ? [`line=${line}`] : []),
    ...(pull ? [`pull=${pull}`] : []),
    ...(view ? [`view=${view}`] : []),
    ...(sail ? ['sail=1'] : []),
  ].join('&');
  return `#/${root}${pin}${query && `?${query}`}`;
}

export function parseAddress(hash: string): Address {
  const text = hash.replace(/^#?\/?/, '');
  if (text === '') return { kind: 'landing' };
  // A GitHub address of a pull request works after the mark as it is.
  if (/^(https:\/\/github\.com\/)?[^/]+\/[^/]+\/pull\/\d/i.test(text)) {
    const parsed = parseRepoAddress(text);
    if (parsed.ok && parsed.pull) return { kind: 'city', ref: parsed.ref, commitSha: null, path: null, line: null, pull: parsed.pull };
  }
  const mark = text.indexOf('?');
  const route = mark < 0 ? text : text.slice(0, mark);
  try {
    const parts = route.replace(/\/$/, '').split('/').map(decodeURIComponent);
    const target = parseTarget(parts);
    if (!target) return { kind: 'invalid' };
    const query = readQuery(mark < 0 ? '' : text.slice(mark + 1));
    const path = query.get('file') || null;
    const line = Number(query.get('line'));
    const pull = Number(query.get('pull'));
    const view = query.get('view');
    return {
      kind: 'city',
      ...target,
      path,
      line: path && isCount(line) ? line : null,
      ...(isCount(pull) && { pull }),
      ...((view === 'start' || (view === 'users' && path)) && { view }),
      ...(query.get('sail') === '1' && { sail: true }),
    };
  } catch {
    return { kind: 'invalid' };
  }
}

const isCount = (value: number): boolean => Number.isSafeInteger(value) && value > 0;

function parseTarget(parts: readonly string[]): { ref: RepoRef; commitSha: string | null } | null {
  const [kind, owner = '', name = '', sha] = parts;
  if (kind === 'demo') return parts.length === 2 && owner === 'v1' ? { ref: DEMO_REF, commitSha: null } : null;
  if (kind !== 'repo') {
    // So does the address of any other page of a repository. It opens the repository, because a branch may contain slashes.
    const ref = kind && owner ? githubRef(kind, owner) : null;
    return ref && { ref, commitSha: null };
  }
  if (parts.length > 4) return null;
  const ref = githubRef(owner, name);
  if (!ref || (sha !== undefined && !SHA.test(sha))) return null;
  return { ref, commitSha: sha?.toLowerCase() ?? null };
}

/** `URLSearchParams` would turn a plus sign into a space, and paths may contain one. */
function readQuery(query: string): Map<string, string> {
  return new Map(
    query.split('&').filter(Boolean).map((pair) => {
      const equals = pair.indexOf('=');
      return equals < 0 ? [pair, ''] : [pair.slice(0, equals), decodeURIComponent(pair.slice(equals + 1))];
    }),
  );
}
