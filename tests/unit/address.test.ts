import { describe, expect, it } from 'vitest';
import { formatAddress, parseAddress, type Address } from '../../src/app/address.ts';
import { readView } from '../../src/app/history.ts';
import { DEMO_REF } from '../../src/domain/repo-ref.ts';
import { COMMIT, REF } from './support.ts';

describe('addresses', () => {
  const places: Exclude<Address, { kind: 'invalid' }>[] = [
    { kind: 'landing' },
    { kind: 'city', ref: DEMO_REF, commitSha: null, path: 'src/harbor/dispatch.ts', line: 4 },
    { kind: 'city', ref: REF, commitSha: null, path: null, line: null },
    { kind: 'city', ref: DEMO_REF, commitSha: null, path: null, line: null, sail: true },
    { kind: 'city', ref: REF, commitSha: COMMIT, path: null, line: null, pull: 24537 },
    { kind: 'city', ref: REF, commitSha: COMMIT, path: 'a.ts', line: null, pull: 7, view: 'users' },
    { kind: 'city', ref: DEMO_REF, commitSha: null, path: null, line: null, view: 'start' },
    { kind: 'city', ref: REF, commitSha: COMMIT, path: 'src/a&sail=0.ts', line: null, sail: true },
    ...['a b/c.ts', 'порт/пристань.ts', '100%/#?&=+.ts', '日本/🚢.ts', "it's (1).ts", '%2F.ts'].map(
      (path) => ({ kind: 'city', ref: REF, commitSha: COMMIT, path, line: 12 }) as const,
    ),
  ];
  it.each(places)('survives a round trip: $path', (place) => expect(parseAddress(formatAddress(place))).toEqual(place));

  it.each(['#/repo/a', '#/repo/a/b/abc123', '#/demo/v9', '#/x', '#/repo/a/%E0%A4%A', '#/repo/a/b?file=%', '#/repo/../b'])(
    'calls %s invalid',
    (hash) => expect(parseAddress(hash)).toEqual({ kind: 'invalid' }),
  );

  it('opens what follows github.com in the address of a page', () => {
    const city = { kind: 'city', ref: REF, commitSha: null, path: null, line: null };
    const page = `${REF.kind === 'github' ? `${REF.owner}/${REF.name}` : ''}`;
    for (const hash of [`#/${page}/pull/7`, `#/${page}/pull/7/files`, `#https://github.com/${page}/pull/7#discussion_r1`]) expect(parseAddress(hash)).toEqual({ ...city, pull: 7 });
    for (const hash of [`#/${page}`, `#/${page}/tree/main/src`]) expect(parseAddress(hash)).toEqual(city);
  });

  it('asks about users only when it knows of whom', () => {
    expect(parseAddress('#/demo/v1?view=users')).not.toHaveProperty('view');
    expect(parseAddress('#/demo/v1?view=else&pull=-1')).toEqual({ kind: 'city', ref: DEMO_REF, commitSha: null, path: null, line: null });
  });

  it.each(['0', '-1', '1.5', 'x', '99999999999999999999'])('ignores line %s', (line) =>
    expect(parseAddress(`#/demo/v1?file=a.ts&line=${line}`)).toMatchObject({ path: 'a.ts', line: null }),
  );

  it('treats foreign history states as empty', () => {
    const empty = { depth: 0, scrollTop: null, pose: null, route: false };
    for (const state of [null, 3, {}, { dh: 1, depth: 'x', pose: { x: NaN } }]) expect(readView(state)).toEqual(empty);
  });
});
