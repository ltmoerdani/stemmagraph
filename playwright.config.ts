import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for the perf harness v177-ii (canvas A/B on-off).
 *
 * Only touches tests/perf with the *.pwtest.ts pattern so vitest
 * (whose include pattern covers tests under src) does not pick these files up, and
 * conversely Playwright does not pick up the vitest suite. The app server runs through
 * vite dev on port 5201 (matching vite.config.ts).
 */
export default defineConfig({
  testDir: './tests/perf',
  testMatch: '**/*.pwtest.ts',
  timeout: 120_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5201/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
