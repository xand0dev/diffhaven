import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { demoSnapshot } from './build/demo-snapshot.ts';

export default defineConfig({
  base: '/diffhaven/',
  plugins: [react(), demoSnapshot()],
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
