// Audit v266 REGISTRATION LOCK: registration of the built service worker must
// be locked to the correct artifact. registerSW.js detects serviceWorker
// support, waits for the load event, then registers /sw.js with root
// scope. index.html must include the injected registerSW script and link the
// manifest.webmanifest. The manifest must carry the app identity, standalone
// scope, and 192 and 512 icons plus maskable variants (v263 regression).
// Test-only: zero configuration changes. The dist artifact is produced by
// "npm run build" before the test (v264/v265 pattern, the gate runs the build first).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const DIST = join(import.meta.dirname, '..', '..', 'dist');
const SW_PATH = join(DIST, 'sw.js');
const REGISTER_PATH = join(DIST, 'registerSW.js');
const MANIFEST_PATH = join(DIST, 'manifest.webmanifest');
const INDEX_PATH = join(DIST, 'index.html');

function loadArtifact(path: string, label: string): string {
  if (!existsSync(path)) {
    throw new Error(`dist/${label} is missing: run "npm run build" before the PWA audit test`);
  }
  return readFileSync(path, 'utf8');
}

describe('pwa registration audit (v266)', () => {
  let sw = '';
  let register = '';
  let manifest = '';
  let index = '';

  beforeAll(() => {
    sw = loadArtifact(SW_PATH, 'sw.js');
    register = loadArtifact(REGISTER_PATH, 'registerSW.js');
    manifest = loadArtifact(MANIFEST_PATH, 'manifest.webmanifest');
    index = loadArtifact(INDEX_PATH, 'index.html');
  });

  it('dist contains sw.js, registerSW.js, manifest.webmanifest, and index.html', () => {
    expect(existsSync(SW_PATH)).toBe(true);
    expect(existsSync(REGISTER_PATH)).toBe(true);
    expect(existsSync(MANIFEST_PATH)).toBe(true);
    expect(existsSync(INDEX_PATH)).toBe(true);
    expect(sw.length).toBeGreaterThan(0);
    expect(register.length).toBeGreaterThan(0);
  });

  it('registerSW.js detects serviceWorker support in navigator', () => {
    expect(register).toMatch(/['"]serviceWorker['"]\s+in\s+navigator/);
  });

  it('registerSW.js waits for the window load event before registering', () => {
    expect(register).toMatch(/window\s*\.\s*addEventListener\s*\(\s*['"]load['"]/);
  });

  it('registerSW.js registers /sw.js with root scope', () => {
    expect(register).toMatch(/navigator\s*\.\s*serviceWorker\s*\.\s*register\s*\(\s*['"]\/sw\.js['"]/);
    expect(register).toMatch(/scope\s*:\s*['"]\/['"]/);
  });

  it('index.html includes the injected registerSW script (vite-plugin-pwa)', () => {
    expect(index).toMatch(/id="vite-plugin-pwa:register-sw"/);
    expect(index).toMatch(/<script[^>]*src="\/registerSW\.js"[^>]*>/);
  });

  it('index.html links manifest.webmanifest via a link rel manifest', () => {
    expect(index).toMatch(/<link[^>]*rel="manifest"[^>]*href="\/manifest\.webmanifest"[^>]*>/);
  });

  it('manifest.webmanifest carries the identity and standalone mode', () => {
    const parsed = JSON.parse(manifest) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      scope?: string;
    };
    expect(parsed.name).toBe('Stemmagraph');
    expect(parsed.short_name).toBe('Stemmagraph');
    expect(parsed.start_url).toBe('/');
    expect(parsed.display).toBe('standalone');
    expect(parsed.scope).toBe('/');
  });

  it('manifest.webmanifest declares 192 and 512 icons plus maskable (v263 regression)', () => {
    const parsed = JSON.parse(manifest) as { icons?: Array<{ src: string; sizes: string; purpose: string }> };
    const icons = parsed.icons ?? [];
    expect(icons.some((i) => i.sizes === '192x192' && i.purpose.includes('any'))).toBe(true);
    expect(icons.some((i) => i.sizes === '512x512' && i.purpose.includes('any'))).toBe(true);
    expect(icons.filter((i) => i.purpose.includes('maskable')).length).toBeGreaterThanOrEqual(2);
  });
});
