import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { contentPolicy } from './build/content-policy.ts';
import { demoSnapshot } from './build/demo-snapshot.ts';

export default defineConfig({
  base: '/diffhaven/',
  plugins: [react(), demoSnapshot(), contentPolicy()],
  // The bundle carries other people's work, so their licences go with it.
  build: { rolldownOptions: { input: ['index.html', 'guide/index.html'] }, target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, license: { fileName: 'licenses.txt' } },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
});
