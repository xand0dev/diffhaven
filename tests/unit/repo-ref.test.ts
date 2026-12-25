import { describe, expect, it } from 'vitest';
import { parseRepoAddress } from '../../src/domain/repo-ref.ts';

const ref = { kind: 'github', owner: 'vitejs', name: 'vite' };

describe('parseRepoAddress', () => {
  it.each([
    'vitejs/vite',
    ' vitejs/vite/ ',
    'github.com/vitejs/vite',
    'https://github.com/vitejs/vite',
    'https://www.github.com/vitejs/vite.git',
    'HTTPS://GitHub.com/vitejs/vite/',
  ])('accepts %s', (text) => expect(parseRepoAddress(text)).toEqual({ ok: true, ref }));

  it.each(['vitejs/vite#12', 'https://github.com/vitejs/vite/pull/12', 'github.com/vitejs/vite/pull/12/files?w=1', 'https://github.com/vitejs/vite/pull/12#issuecomment-1'])(
    'takes the pull request from %s',
    (text) => expect(parseRepoAddress(text)).toEqual({ ok: true, ref, pull: 12 }),
  );

  it.each([
    ['https://github.com/a/b/pull/x', 'not-a-root'],
    ['', 'blank'],
    ['https://example.com/a/b', 'not-github'],
    ['http://github.com/a/b', 'not-github'],
    ['https://github.com.evil.org/a/b', 'not-github'],
    ['https://user@github.com/a/b', 'not-github'],
    ['git@github.com:a/b.git', 'not-github'],
    ['gitlab.com/a/b', 'not-github'],
    ['javascript:alert(1)', 'not-github'],
    ['vite', 'not-a-root'],
    ['https://github.com/a/b/tree/main', 'not-a-root'],
    ['a/b?x=1', 'not-a-root'],
    ['-bad/name', 'invalid-name'],
    ['a/..', 'invalid-name'],
    ['a/b c', 'invalid-name'],
  ])('rejects %j as %s', (text, reason) => expect(parseRepoAddress(text)).toEqual({ ok: false, reason }));
});
