import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Vitest configuration dedicated to the v447 perf benchmark (test-only).
// Separate from vitest.config.ts so the main suite (src/**) is not
// loaded when running the tests/perf baseline, and vice versa the
// perf baseline is not loaded by `vitest run` of the main suite.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../../src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/perf/**/*.test.ts'],
    testTimeout: 120000,
  },
});
