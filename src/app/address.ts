import { DEMO_REF, githubRef } from '../domain/repo-ref.ts';
import type { RepoRef } from '../domain/types.ts';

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
    };

const SHA = /^[0-9a-f]{40}$/i;

export function formatAddress(address: Exclude<Address, { kind: 'invalid' }>): string {
  if (address.kind === 'landing') return '#/';
  const { ref, commitSha, path, line, sail } = address;
  const root = ref.kind === 'demo' ? `demo/${ref.version}` : `repo/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}`;
  const pin = ref.kind === 'github' && commitSha ? `/${commitSha}` : '';
  const query = [
    ...(path === null ? [] : [`file=${encodeURIComponent(path)}`]),
    ...(path !== null && line ? [`line=${line}`] : []),
    ...(sail ? ['sail=1'] : []),
  ].join('&');
  return `#/${root}${pin}${query && `?${query}`}`;
}

export function parseAddress(hash: string): Address {
  const text = hash.replace(/^#?\/?/, '');
  if (text === '') return { kind: 'landing' };
  const mark = text.indexOf('?');
  const route = mark < 0 ? text : text.slice(0, mark);
  try {
    const parts = route.replace(/\/$/, '').split('/').map(decodeURIComponent);
    const target = parseTarget(parts);
    if (!target) return { kind: 'invalid' };
    const query = readQuery(mark < 0 ? '' : text.slice(mark + 1));
    const path = query.get('file') || null;
    const line = Number(query.get('line'));
    const place = { kind: 'city', ...target, path, line: path && Number.isSafeInteger(line) && line > 0 ? line : null } as const;
    return query.get('sail') === '1' ? { ...place, sail: true } : place;
  } catch {
    return { kind: 'invalid' };
  }
}

function parseTarget(parts: readonly string[]): { ref: RepoRef; commitSha: string | null } | null {
  const [kind, owner = '', name = '', sha] = parts;
  if (kind === 'demo') return parts.length === 2 && owner === 'v1' ? { ref: DEMO_REF, commitSha: null } : null;
  if (kind !== 'repo' || parts.length > 4) return null;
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
