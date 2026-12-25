import { describe, expect, it } from 'vitest';
import { isSettings, parseSettings, readAliases } from '../../src/code/aliases.ts';
import { createResolver } from '../../src/code/resolve.ts';
import { snapshotOf } from './support.ts';

/** Resolves in a project that consists of settings with text and files without. */
function project(settings: Readonly<Record<string, unknown>>, files: readonly string[]) {
  const texts = new Map(Object.entries(settings).map(([path, value]) => [path, typeof value === 'string' ? value : JSON.stringify(value)]));
  const resolve = createResolver(snapshotOf([...texts.keys(), ...files]), readAliases(texts));
  return (from: string, specifier: string) => {
    const result = resolve(from, specifier);
    return result.status === 'resolved' ? result.path : result.status === 'unresolved' ? result.reason : result.status;
  };
}

describe('names without dots', () => {
  it('reads settings with comments and trailing commas', () => {
    expect(parseSettings('{\n // a "note"\n "a": "http://x", /* b */ "c": [1,],\n}')).toEqual({ a: 'http://x', c: [1] });
    expect(parseSettings('nonsense')).toBeNull();
    expect(['tsconfig.json', 'a/tsconfig.app.json', 'jsconfig.json', 'package.json', 'mypackage.json', 'node_modules/a/package.json'].map(isSettings)).toEqual([true, true, true, true, false, false]);
  });

  it('follows the paths of the nearest settings, exact names first', () => {
    const at = project(
      {
        'tsconfig.json': '{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"], "@/env": ["config/env.ts"] } } }',
        'apps/web/tsconfig.json': { extends: '../../tsconfig.json', compilerOptions: { paths: { '~/*': ['./app/*'] } } },
        'apps/api/tsconfig.json': { extends: '../../tsconfig.json' },
      },
      ['src/a.ts', 'src/ui/index.tsx', 'config/env.ts', 'apps/web/app/page.tsx', 'apps/api/main.ts'],
    );
    expect(at('src/a.ts', '@/ui')).toBe('src/ui/index.tsx');
    expect(at('src/a.ts', '@/env')).toBe('config/env.ts');
    expect(at('src/a.ts', '@/nowhere')).toBe('not-found');
    expect(at('src/a.ts', 'react')).toBe('package');
    expect(at('src/a.ts', 'src/ui')).toBe('src/ui/index.tsx');
    expect(at('apps/web/app/page.tsx', '~/page')).toBe('apps/web/app/page.tsx');
    expect(at('apps/web/app/page.tsx', '@/ui')).toBe('package');
    expect(at('apps/api/main.ts', '@/ui')).toBe('src/ui/index.tsx');
  });

  it('finds rules that are kept beside the main settings', () => {
    const at = project({ 'tsconfig.json': { references: [{ path: './tsconfig.app.json' }] }, 'tsconfig.app.json': { compilerOptions: { paths: { '@/*': ['./src/*'] } } } }, ['src/a.ts']);
    expect(at('src/a.ts', '@/a')).toBe('src/a.ts');
  });

  it('knows the packages of a workspace and prefers their sources to what is built from them', () => {
    const at = project(
      {
        'package.json': { name: 'root' },
        'packages/core/package.json': { name: '@x/core', exports: { '.': { import: './dist/index.mjs', types: './dist/index.d.ts' }, './utils/*': './dist/utils/*.js' }, imports: { '#own/*': './src/own/*.ts' } },
        'packages/old/package.json': { name: 'old', main: 'lib/main.js' },
        'fixtures/a/package.json': { name: 'twice' },
        'fixtures/b/package.json': { name: 'twice' },
      },
      ['packages/core/src/index.ts', 'packages/core/src/utils/list.ts', 'packages/core/src/own/x.ts', 'packages/old/src/main.ts', 'packages/old/src/part.ts', 'fixtures/a/index.js', 'fixtures/b/index.js'],
    );
    expect(at('packages/old/src/main.ts', '@x/core')).toBe('packages/core/src/index.ts');
    expect(at('packages/old/src/main.ts', '@x/core/utils/list')).toBe('packages/core/src/utils/list.ts');
    expect(at('packages/core/src/index.ts', '#own/x')).toBe('packages/core/src/own/x.ts');
    expect(at('packages/core/src/index.ts', 'old')).toBe('packages/old/src/main.ts');
    expect(at('packages/core/src/index.ts', 'old/part')).toBe('packages/old/src/part.ts');
    expect(at('packages/core/src/index.ts', 'twice')).toBe('package');
  });
});
