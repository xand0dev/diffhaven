import type { RepoRef } from './types.ts';

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

export const DEMO_REF: RepoRef = { kind: 'demo', version: 'v1' };

export type ParsedAddress =
  | { readonly ok: true; readonly ref: RepoRef & { kind: 'github' }; readonly pull?: number }
  | { readonly ok: false; readonly reason: 'blank' | 'not-github' | 'not-a-root' | 'invalid-name' };

export function githubRef(owner: string, name: string): (RepoRef & { kind: 'github' }) | null {
  if (!OWNER.test(owner) || !NAME.test(name) || name === '.' || name === '..') return null;
  return { kind: 'github', owner, name };
}

/** What people copy from a pull request: any of its tabs, or `owner/repo#12`. */
const PULL = /^([^/]+)\/([^/#?]+)(?:\/pull\/|#)([1-9]\d{0,8})(?:[/?#].*)?$/;

/** Accepts `owner/repo`, the root address of a public github.com repository, or a pull request in it. Never touches the network. */
export function parseRepoAddress(input: string): ParsedAddress {
  const text = input.trim();
  if (text === '') return { ok: false, reason: 'blank' };

  let path = text;
  const hosted = /^(?:https:\/\/)?(?:www\.)?github\.com(?=\/|$)/i.exec(text);
  if (hosted) path = text.slice(hosted[0].length).replace(/^\//, '');
  else if (/^[a-z][a-z0-9+.-]*:/i.test(text) || /^[^/]+\.[a-z]{2,}\/[^/]+\/./i.test(text) || text.includes('@')) {
    return { ok: false, reason: 'not-github' };
  }
  const [, holder = '', project = '', number] = PULL.exec(path) ?? [];
  if (number !== undefined) {
    const ref = githubRef(holder, project);
    return ref ? { ok: true, ref, pull: Number(number) } : { ok: false, reason: 'invalid-name' };
  }
  if (/[?#\\]/.test(path)) return { ok: false, reason: 'not-a-root' };

  const parts = path.replace(/\/$/, '').split('/');
  if (parts.length !== 2) return { ok: false, reason: 'not-a-root' };
  const [owner = '', rawName = ''] = parts;
  const ref = githubRef(owner, rawName.replace(/\.git$/i, ''));
  return ref ? { ok: true, ref } : { ok: false, reason: 'invalid-name' };
}

export const refLabel = (ref: RepoRef): string =>
  ref.kind === 'demo' ? 'Demo port' : `${ref.owner}/${ref.name}`;

/** Identity used for seeds and caches. GitHub names are case-insensitive. */
export const refKey = (ref: RepoRef): string =>
  ref.kind === 'demo' ? `demo:${ref.version}` : `${ref.owner}/${ref.name}`.toLowerCase();
