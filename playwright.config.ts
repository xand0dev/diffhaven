import { defineConfig } from '@playwright/test';

/** Runs against the production build, because that is what visitors get. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 30_000 },
  workers: process.env.CI ? 1 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/diffhaven/',
    // Software rendering pays for every pixel, so the hosted runner gets a smaller window.
    viewport: process.env.CI ? { width: 1000, height: 640 } : { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    channel: 'chromium',
    launchOptions: {
      args: process.env.CI
        ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
        : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/diffhaven/',
    reuseExistingServer: !process.env.CI,
  },
});
