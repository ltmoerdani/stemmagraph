import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config'

// Stemmagraph test suite foundation (S-15).
// Node environment: every test exercises pure modules without a DOM.
// Uses vitest.config.ts (instead of stacking on vite.config.ts) so the
// application build config is not loaded when running tests.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
