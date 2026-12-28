import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.js',
  fullyParallel: true,
  workers: 2,
  timeout: 120_000,
  reporter: 'list',
  expect: { timeout: 10_000 },
  // Uses the installed Google Chrome, so no extra browser download is needed.
  use: { baseURL: 'http://localhost:3100', channel: 'chrome', actionTimeout: 10_000, trace: 'retain-on-failure' },
  webServer: { command: 'node tests/e2e/server.js', url: 'http://localhost:3100/api/health', reuseExistingServer: false, timeout: 180_000 },
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
});
