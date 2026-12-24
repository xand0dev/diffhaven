import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { contentPolicy } from './build/content-policy.ts';
import { demoSnapshot } from './build/demo-snapshot.ts';

export default defineConfig({
  base: '/diffhaven/',
  plugins: [react(), demoSnapshot(), contentPolicy()],
  build: { target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
