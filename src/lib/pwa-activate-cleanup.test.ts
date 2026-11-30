// Audit v265 ACTIVATE CLEANUP: the built service worker must clean up
// old-version caches when the activate cycle runs via cleanupOutdatedCaches, with
// caches.keys plus caches.delete support in the workbox runtime, take effect immediately
// via skipWaiting plus clientsClaim, and still use the v264 navigation
// fallback to index.html. Test-only: zero configuration changes. The dist artifact
// is produced by "npm run build" before the test (CI pattern, the gate runs the build first).

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const DIST = join(import.meta.dirname, '..', '..', 'dist');
const SW_PATH = join(DIST, 'sw.js');

function loadSw(): string {
  if (!existsSync(SW_PATH)) {
    throw new Error('dist/sw.js is missing: run "npm run build" before the PWA audit test');
  }
  return readFileSync(SW_PATH, 'utf8');
}

function loadWorkbox(): string {
  const files = readdirSync(DIST).filter(
    (f) => f.startsWith('workbox-') && f.endsWith('.js'),
  );
  if (files.length === 0) {
    throw new Error('dist has no workbox chunk: run "npm run build" before the PWA audit test');
  }
  return files.map((f) => readFileSync(join(DIST, f), 'utf8')).join('\n');
}

describe('pwa activate cleanup audit (v265)', () => {
  let sw = '';
  let workbox = '';

  beforeAll(() => {
    sw = loadSw();
    workbox = loadWorkbox();
  });

  it('dist contains sw.js and the built workbox chunk', () => {
    expect(existsSync(SW_PATH)).toBe(true);
    expect(workbox.length).toBeGreaterThan(0);
  });

  it('sw.js calls cleanupOutdatedCaches on activate', () => {
    expect(sw).toMatch(/cleanupOutdatedCaches\s*\(\s*\)/);
  });

  it('the workbox runtime scans old caches via caches.keys', () => {
    expect(workbox).toMatch(/caches\s*\.\s*keys\s*\(/);
  });

  it('the workbox runtime deletes old caches via caches.delete', () => {
    expect(workbox).toMatch(/caches\s*\.\s*delete\s*\(/);
  });

  it('sw.js activates immediately via skipWaiting', () => {
    expect(sw).toMatch(/skipWaiting\s*\(/);
  });

  it('sw.js takes control of clients via clientsClaim', () => {
    expect(sw).toMatch(/clientsClaim\s*\(\s*\)/);
  });

  it('sw.js keeps the index.html navigation fallback (v264 regression)', () => {
    expect(sw).toMatch(/NavigationRoute/);
    expect(sw).toMatch(/index\.html/);
  });
});
