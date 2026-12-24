import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readDemoPort } from '../../build/demo-snapshot.ts';

const checks = readdirSync(new URL('../../demo/port/tests', import.meta.url)).filter((name) => name.endsWith('.test.ts'));

describe('the bundled port project', () => {
  it.each(checks)('passes its own %s', async (name) => {
    await import(/* @vite-ignore */ new URL(`../../demo/port/tests/${name}`, import.meta.url).pathname);
  });

  it('is labelled as a demo and carries no Git identity', async () => {
    const { snapshot, contents } = await readDemoPort();
    expect(snapshot.id).toEqual({ kind: 'demo', version: 'v1' });
    expect(snapshot.files.every((file) => file.blobSha === null)).toBe(true);
    expect(snapshot.suggestedPath).toBe('src/harbor/dispatch.ts');
    expect(Object.keys(contents).sort()).toEqual(snapshot.files.map((file) => file.path));
  });
});
